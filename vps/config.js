// Cấu hình cho bản chạy trên VPS (Docker chép đè lên config.js của bản GitHub Pages).
window.APP_CONFIG = {
  DATA_SOURCE: "vps",   // "vps" hoặc "supabase"; sửa xong chạy: docker compose up -d --build
  VPS_API: "/api",
  SUPABASE_URL: "https://fdmnbhtnjpahkqpvzacf.supabase.co",
  SUPABASE_KEY: "sb_publishable_vuBoF_CvB9vZDLWirOBLLQ_oeugQEX5",
  YOUTUBE_PLAYLIST: "PLLBbe7EjWE6g",
};
