import { ApiError, apiClient } from "@/lib/apiClient";

export interface KakaoPlaceCandidate {
  id: string;
  placeName: string;
  roadAddress: string;
  jibunAddress: string;
  address: string;
  x: string;
  y: string;
  phone: string;
  placeUrl: string;
}

interface KakaoPlaceSearchItem {
  id?: string;
  place_name?: string;
  road_address_name?: string;
  address_name?: string;
  address?: string;
  x?: string;
  y?: string;
  phone?: string;
  place_url?: string;
}

export class KakaoPlaceRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "KakaoPlaceRequestError";
    this.status = status;
  }
}

function mapPlace(item: KakaoPlaceSearchItem): KakaoPlaceCandidate {
  return {
    id: item.id || "",
    placeName: item.place_name || "",
    roadAddress: item.road_address_name || "",
    jibunAddress: item.address_name || "",
    address: item.address || item.road_address_name || item.address_name || "",
    x: item.x || "",
    y: item.y || "",
    phone: item.phone || "",
    placeUrl: item.place_url || "",
  };
}

export async function searchKakaoPlaces(query: string): Promise<KakaoPlaceCandidate[]> {
  const params = new URLSearchParams({ query });
  try {
    const body = await apiClient.get<{
      ok?: boolean;
      items?: KakaoPlaceSearchItem[];
      error?: string;
    }>(`/api/kakao-place-search?${params.toString()}`);

    if (body.ok === false) {
      throw new KakaoPlaceRequestError(body.error || "카카오 장소 검색에 실패했습니다.", 500);
    }

    return (body.items || []).map(mapPlace);
  } catch (err) {
    if (err instanceof KakaoPlaceRequestError) throw err;
    if (err instanceof ApiError) {
      throw new KakaoPlaceRequestError(err.message || "카카오 장소 검색에 실패했습니다.", err.status);
    }
    throw new KakaoPlaceRequestError("카카오 장소 검색에 실패했습니다.", 500);
  }
}
