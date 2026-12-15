import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

const EXIT_CONFIRM_WINDOW_MS = 2000;

/**
 * 안드로이드 하드웨어 뒤로가기 버튼과 wouter 라우팅을 연동한다.
 * - 웹 브라우저에서는 아무 동작도 등록하지 않는다.
 * - 하위 경로: 히스토리가 있으면 뒤로가기, 없으면 루트("/")로 이동
 * - 루트("/") 화면: 2초 내 두 번 누르면 앱 종료, 첫 번째 입력 시 안내 토스트 표시
 */
export function useAndroidBackButton(): void {
  const [location, navigate] = useLocation();
  const locationRef = useRef(location);
  const navigateRef = useRef(navigate);
  const lastBackPressRef = useRef(0);

  locationRef.current = location;
  navigateRef.current = navigate;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    const listenerPromise = CapApp.addListener("backButton", ({ canGoBack }) => {
      const currentPath = locationRef.current;

      if (currentPath !== "/") {
        if (canGoBack && window.history.length > 1) {
          window.history.back();
        } else {
          navigateRef.current("/", { replace: true });
        }
        return;
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < EXIT_CONFIRM_WINDOW_MS) {
        void CapApp.exitApp();
        return;
      }

      lastBackPressRef.current = now;
      toast("한 번 더 누르면 앱이 종료됩니다.", {
        duration: EXIT_CONFIRM_WINDOW_MS,
      });
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, []);
}
