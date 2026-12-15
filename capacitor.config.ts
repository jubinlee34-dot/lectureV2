import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.lecturev2.app",
  appName: "강의관리앱",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
