import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HttpError } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import type { AppBindings, Env } from "../types";

interface Coords {
  x: string;
  y: string;
}

interface KakaoPlaceDocument {
  id?: string;
  place_name?: string;
  road_address_name?: string;
  address_name?: string;
  x?: string;
  y?: string;
  phone?: string;
  place_url?: string;
}

const NAVER_MAPS_BASE_URL = "https://maps.apigw.ntruss.com";
const NAVER_AUTH_ERROR_MESSAGE =
  "네이버 인증 실패: API 키, 헤더 방식, 서비스 활성화 상태를 확인하세요";
const KAKAO_LOCAL_KEYWORD_SEARCH_URL = "https://dapi.kakao.com/v2/local/search/keyword.json";
const KAKAO_MEMO_WORDS = ["지역아동센터", "지역아동", "강의", "교육", "수업"];
const MAX_KAKAO_FALLBACK_QUERIES = 3;

function getNaverKeys(env: Env): { clientId: string; clientSecret: string } {
  const clientId = env.NAVER_MAPS_CLIENT_ID?.trim();
  const clientSecret = env.NAVER_MAPS_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new HttpError(503, "네이버 Maps API 키(NAVER_MAPS_CLIENT_ID, NAVER_MAPS_CLIENT_SECRET)가 설정되지 않았습니다.");
  }
  return { clientId, clientSecret };
}

function getKakaoKey(env: Env): string {
  const apiKey = env.KAKAO_REST_API_KEY?.trim();
  if (!apiKey) {
    throw new HttpError(503, "카카오 REST API 키(KAKAO_REST_API_KEY)가 설정되지 않았습니다.");
  }
  return apiKey;
}

async function fetchNaverJson<T>(url: string, clientId: string, clientSecret: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      "x-ncp-apigw-api-key-id": clientId,
      "x-ncp-apigw-api-key": clientSecret,
      Accept: "application/json",
    },
  });
  const body = await response.text().catch(() => "");

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(response.status as ContentfulStatusCode, NAVER_AUTH_ERROR_MESSAGE);
    }
    throw new HttpError(502, `Naver Maps API failed with status ${response.status}`);
  }

  return JSON.parse(body) as T;
}

async function geocodeNaver(query: string, clientId: string, clientSecret: string): Promise<Coords> {
  const cleanQuery = query.replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (!cleanQuery) {
    throw new HttpError(400, "주소 검색어가 비어 있습니다");
  }

  const url = `${NAVER_MAPS_BASE_URL}/map-geocode/v2/geocode?query=${encodeURIComponent(cleanQuery)}`;
  const data = await fetchNaverJson<{
    status?: string;
    addresses?: Array<{ x: string; y: string }>;
  }>(url, clientId, clientSecret);

  if (data.status !== "OK" || !data.addresses?.length) {
    throw new HttpError(404, `Address not found: ${cleanQuery}`);
  }

  return { x: data.addresses[0].x, y: data.addresses[0].y };
}

async function getDirectionsNaver(start: Coords, goal: Coords, clientId: string, clientSecret: string) {
  const params = new URLSearchParams({
    start: `${start.x},${start.y}`,
    goal: `${goal.x},${goal.y}`,
    option: "trafast",
  });
  const url = `${NAVER_MAPS_BASE_URL}/map-direction/v1/driving?${params.toString()}`;
  const data = await fetchNaverJson<{
    route?: {
      trafast?: Array<{ summary?: { distance: number; duration: number } }>;
      traoptimal?: Array<{ summary?: { distance: number; duration: number } }>;
    };
  }>(url, clientId, clientSecret);

  const summary = data.route?.trafast?.[0]?.summary ?? data.route?.traoptimal?.[0]?.summary;
  if (!summary) {
    throw new HttpError(404, "No route found in Naver directions response");
  }

  return {
    distanceKm: Number((summary.distance / 1000).toFixed(1)),
    durationMin: Math.round(summary.duration / 60000),
    realData: true,
  };
}

function normalizeKakaoQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ");
}

function removeParentheticalText(query: string): string {
  return normalizeKakaoQuery(query.replace(/\s*[([{（［【].*?[)\]}）］】]\s*/g, " "));
}

function removeMemoWords(query: string): string {
  return normalizeKakaoQuery(
    KAKAO_MEMO_WORDS.reduce((next, word) => next.replace(new RegExp(`\\s*${word}\\s*`, "g"), " "), query)
  );
}

function removeLastToken(query: string): string {
  const tokens = normalizeKakaoQuery(query).split(" ").filter(Boolean);
  return tokens.length < 2 ? "" : tokens.slice(0, -1).join(" ");
}

function buildKakaoFallbackQueries(query: string): string[] {
  const clean = normalizeKakaoQuery(query);
  const candidates = [
    clean,
    removeParentheticalText(clean),
    removeMemoWords(removeParentheticalText(clean)),
    removeLastToken(removeMemoWords(removeParentheticalText(clean))),
    removeLastToken(removeParentheticalText(clean)),
  ];
  const unique: string[] = [];
  for (const candidate of candidates) {
    if (candidate && !unique.includes(candidate)) {
      unique.push(candidate);
    }
  }
  return [unique[0], ...unique.slice(1, MAX_KAKAO_FALLBACK_QUERIES + 1)].filter(Boolean);
}

async function fetchKakaoDocuments(query: string, apiKey: string, size?: string): Promise<KakaoPlaceDocument[]> {
  const clean = query.trim();
  if (!clean) {
    throw new HttpError(400, "검색어를 입력하세요.");
  }

  for (const searchQuery of buildKakaoFallbackQueries(clean)) {
    const params = new URLSearchParams({ query: searchQuery });
    if (size) params.set("size", size);

    const response = await fetch(`${KAKAO_LOCAL_KEYWORD_SEARCH_URL}?${params.toString()}`, {
      headers: {
        Authorization: `KakaoAK ${apiKey}`,
        Accept: "application/json",
      },
    });
    const body = await response.text().catch(() => "");

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new HttpError(response.status as ContentfulStatusCode, "카카오 인증 실패: REST API 키 설정을 확인하세요.");
      }
      throw new HttpError(502, `Kakao Local API failed with status ${response.status}`);
    }

    const data = JSON.parse(body) as { documents?: KakaoPlaceDocument[] };
    const documents = data.documents ?? [];
    if (documents.length > 0) {
      return documents;
    }
  }

  return [];
}

export const proxyRoutes = new Hono<AppBindings>();

proxyRoutes.use("*", requireAuth);

proxyRoutes.get("/naver-directions", async (c) => {
  const health = c.req.query("health") || "";
  if (health === "1") {
    const hasId = Boolean(c.env.NAVER_MAPS_CLIENT_ID?.trim());
    const hasSecret = Boolean(c.env.NAVER_MAPS_CLIENT_SECRET?.trim());
    return c.json({
      configured: hasId && hasSecret,
      naverApiKeyIdExists: hasId,
      naverApiKeyExists: hasSecret,
    });
  }

  const { clientId, clientSecret } = getNaverKeys(c.env);
  const query = c.req.query("query") || "";
  const start = c.req.query("start") || "";
  const goal = c.req.query("goal") || "";
  const goalX = c.req.query("goalX") || "";
  const goalY = c.req.query("goalY") || "";
  const hasGoalCoords = Boolean(goalX && goalY);

  if (!query && !(start && (goal || hasGoalCoords))) {
    throw new HttpError(400, "Missing query or start/goal parameters");
  }

  if (query) {
    return c.json(await geocodeNaver(query, clientId, clientSecret));
  }

  const startCoords = await geocodeNaver(start, clientId, clientSecret);
  const goalCoords = hasGoalCoords
    ? { x: goalX, y: goalY }
    : await geocodeNaver(goal, clientId, clientSecret);
  return c.json(await getDirectionsNaver(startCoords, goalCoords, clientId, clientSecret));
});

proxyRoutes.get("/kakao-place-search", async (c) => {
  const apiKey = getKakaoKey(c.env);
  const query = c.req.query("query") || "";
  const documents = await fetchKakaoDocuments(query, apiKey);

  const items = documents.map((doc) => {
    const roadAddress = doc.road_address_name || "";
    const jibunAddress = doc.address_name || "";
    return {
      id: doc.id || "",
      place_name: doc.place_name || "",
      road_address_name: roadAddress,
      address_name: jibunAddress,
      address: roadAddress || jibunAddress,
      x: doc.x || "",
      y: doc.y || "",
      phone: doc.phone || "",
      place_url: doc.place_url || "",
    };
  });

  return c.json({ ok: true, items });
});

proxyRoutes.get("/kakao-places", async (c) => {
  const health = c.req.query("health") || "";
  if (health === "1") {
    const configured = Boolean(c.env.KAKAO_REST_API_KEY?.trim());
    return c.json({
      configured,
      kakaoRestApiKeyExists: configured,
    });
  }

  const apiKey = getKakaoKey(c.env);
  const query = c.req.query("query") || "";
  const documents = await fetchKakaoDocuments(query, apiKey, "10");

  const places = documents.map((doc) => ({
    placeName: doc.place_name || "",
    roadAddress: doc.road_address_name || "",
    jibunAddress: doc.address_name || "",
    x: doc.x || "",
    y: doc.y || "",
  }));

  return c.json({ places });
});
