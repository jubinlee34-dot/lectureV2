import { ApiError, apiClient } from "@/lib/apiClient";

export interface RouteInfo {
  distanceKm: number;
  durationMin: number;
  realData: boolean;
}

export interface Coords {
  x: string;
  y: string;
}

export class NaverRouteRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "NaverRouteRequestError";
    this.status = status;
  }
}

export async function getCoordinates(address: string): Promise<Coords> {
  const params = new URLSearchParams({ query: address });
  try {
    return await apiClient.get<Coords>(`/api/naver-directions?${params.toString()}`);
  } catch (err) {
    if (err instanceof ApiError) {
      throw new NaverRouteRequestError(err.message, err.status);
    }
    throw new NaverRouteRequestError(
      err instanceof Error ? err.message : "Naver route API error",
      500
    );
  }
}

export async function getRouteInfo(
  startAddress: string,
  endAddress: string,
  goalCoords?: Coords
): Promise<RouteInfo> {
  const params = new URLSearchParams({ start: startAddress, goal: endAddress });
  if (goalCoords?.x && goalCoords.y) {
    params.set("goalX", goalCoords.x);
    params.set("goalY", goalCoords.y);
  }
  try {
    return await apiClient.get<RouteInfo>(`/api/naver-directions?${params.toString()}`);
  } catch (err) {
    if (err instanceof ApiError) {
      throw new NaverRouteRequestError(err.message, err.status);
    }
    throw new NaverRouteRequestError(
      err instanceof Error ? err.message : "Naver route API error",
      500
    );
  }
}

export function getNaverMapUrl(startAddress: string, endAddress: string): string {
  const params = new URLSearchParams({
    menu: "route",
    stext: startAddress || "",
    etext: endAddress || "",
    pathType: "0",
  });
  return `https://map.naver.com/index.nhn?${params.toString()}`;
}

export function formatDistanceKm(distanceKm?: number | null): string {
  return typeof distanceKm === "number" ? `${distanceKm.toFixed(1)} km` : "";
}

export function formatDurationMin(durationMin?: number | null): string {
  if (typeof durationMin !== "number") return "";
  if (durationMin < 60) return `${durationMin}\uBD84`;
  const hours = Math.floor(durationMin / 60);
  const minutes = durationMin % 60;
  return minutes > 0 ? `${hours}\uC2DC\uAC04 ${minutes}\uBD84` : `${hours}\uC2DC\uAC04`;
}
