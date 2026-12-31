// Cấu hình cho bản GitHub Pages. Bản VPS dùng vps/config.js, đổi nguồn dữ liệu thì sửa cả hai file.
// Publishable key được phép công khai: quyền ghi do Row Level Security kiểm soát.
// TUYỆT ĐỐI không dán secret / service_role key vào đây.
window.APP_CONFIG = {
  DATA_SOURCE: "vps",   // "vps", "supabase", hoặc "demo" = chạy thử với dữ liệu mẫu
  VPS_API: "https://caulong.187.124.208.161.sslip.io/api",
  SUPABASE_URL: "https://fdmnbhtnjpahkqpvzacf.supabase.co",
  SUPABASE_KEY: "sb_publishable_vuBoF_CvB9vZDLWirOBLLQ_oeugQEX5",
  YOUTUBE_PLAYLIST: "PLLBbe7EjWE6g",
};
