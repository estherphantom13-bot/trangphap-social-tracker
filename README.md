# Trang Pháp · 庄法 — Social Media Tracker

Dashboard tiếng Việt, tone hồng, responsive và dark mode. Thu thập kết quả công khai từ 6 nền tảng; không phải toàn bộ dữ liệu. Không lưu riêng thông tin tác giả, nội dung hay bình luận; liên kết bài đăng có thể chứa username hoặc tham số cần để mở bài.

## Cài đặt
1. Repo public, main. Mở Apify Console > Billing, giữ gói Free (5 USD credit, không nâng cấp).
2. Apify Console > Settings > API & Integrations > Create new token. Không đưa token vào code hoặc chat.
3. GitHub repo > Settings > Secrets and variables > Actions > New repository secret, tên APIFY_TOKEN, giá trị token. Token riêng hết hạn 29/03/2027 UTC; cần gia hạn hoặc thay token trước ngày đó. Chỉ cấp Read, Run, List runs cho sáu Actor (Threads dùng Actor mới), restricted mode, truy cập kho mặc định của lần chạy và Create cho kho mới (request queue), không cấp quyền đọc/sửa mọi kho có sẵn.
4. Settings > Pages > Deploy from a branch > main > /docs > Save.
5. Settings > Actions > General: bảo đảm workflow có quyền contents:write; không dùng PAT nếu không cần.
6. Actions > Trang Phap Social Tracker > Run workflow > main. Kiểm tra logs và docs/data.json. Workflow push chỉ chạy unit tests, không gọi Apify.
7. Dashboard: https://estherphantom13-bot.github.io/trangphap-social-tracker/

## Thu thập
| Nền tảng | Từ khóa | Actor |
|---|---|---|
| Facebook | TrangPhap | apify/facebook-hashtag-scraper |
| TikTok | TrangPhap | clockworks/tiktok-hashtag-scraper |
| Threads | #TrangPhap, 庄法 | monkey.d.scraping/threads-search-scraper |
| Weibo | 庄法 | dataxapi/weibo-scraper |
| Xiaohongshu | 庄法 | dataxapi/xiaohongshu-scraper |
| YouTube | Trang Pháp | streamers/youtube-scraper |

Input và output đối chiếu tài liệu tại https://apify.com/ACTOR/input-schema và /output-schema; Threads dùng README output example. YouTube lấy video và Shorts, không tải video/phụ đề hay comment text. Facebook đang bảo trì tại thời điểm đối chiếu. DataXAPI có giới hạn mẫu riêng trên Free. Đã chạy thật ngày 28/12/2026. Facebook cũng hỗ trợ permalink_url và play_count của Reel; nếu không có ngày đăng hoặc tương tác thì giữ null.

Cron chạy hàng ngày 23:00 UTC (06:00 VN), kiểm tra parity ngày để thu thập cách ngày. Run tay được phép; chọn retry_failed_only để chỉ chạy lại nền tảng đang lỗi, tránh dùng credit cho nền tảng đã thành công. Ngày nghỉ không gọi API. GitHub có thể trễ lịch; lịch tự động có thể bị tắt sau 60 ngày không hoạt động. Workflow yêu cầu Pages build qua API sau khi commit; dashboard đọc cả raw JSON từ main và bản Pages, chọn bản có thời gian mới hơn để giảm trễ cache.

## Ngân sách
6 × 0.05 × 16 = 4.80 USD dự phòng tối đa tháng dương lịch. Giữ cap 0.05 USD/Actor thấp hơn trần yêu cầu 0.06. Facebook 10 bài mặc định do giá niêm yết 0.005 USD/bài, các nền tảng khác tối đa 20 bài; giới hạn thực tế có thể thấp hơn do giá. Trước khi gọi Actor kiểm tra pricing model, giới hạn PPE qua maxTotalChargeUsd và PPR qua maxItems. Bỏ qua nếu không xác minh giá. Ngân sách dự phòng không phải billing thực tế; có thể khác chu kỳ Apify hoặc nếu workflow bị hủy trước commit. Không nâng cấp gói trả phí. Tài nguyên, giới hạn Actor và giá có thể thay đổi.

## Dữ liệu
Chỉ lưu platform, id, link, publishedAt, like, comment, share, view; metadata trạng thái và ngân sách ở cấp cao nhất. Không thêm author. Dữ liệu thô có thể tồn tại tại Apify. Dedupe theo platform:id, cập nhật số quan sát mới nhất, không cộng lặp. Chỉ số chưa có là null. YouTube share không được cung cấp. Threads dùng shareCount hoặc repostCount; Weibo reposts. Biểu đồ theo ngày đăng UTC+7. Tổng tương tác = like + comment + share có dữ liệu; không tính view. Bài thiếu ngày không xuất hiện trên biểu đồ. Nếu một Actor lỗi, Actor khác tiếp tục và dữ liệu cũ giữ nguyên. Tìm kiếm có thể không liên quan hoàn toàn, số liệu có thể thiếu.

## Bảo trì
Sửa config.json để bật/tắt, đổi keyword hoặc giới hạn. Nếu đổi Actor phải đối chiếu schema và sửa normalize/makeInput tương ứng. Không tăng budget vượt gói Free. HTTP 401/403: kiểm tra Secret và quyền, Actor/Billing; lỗi schema: xem Apify logs. Không tự retry Actor mất phí. Để xem dữ liệu mới nhất nhấn Làm mới (không tốn credit). Nếu raw.githubusercontent.com bị chặn, dashboard fallback dữ liệu Pages và cảnh báo có thể cũ. GitHub có thể cache dữ liệu vài phút.

## Kiểm thử
Node 22, không có dependency ngoài. Chạy node --test scripts/collect.test.mjs. Unit tests dùng fixture tổng hợp, không gọi API và không đưa số liệu giả vào dashboard.

## Báo cáo tháng
- Bộ lọc tháng đăng theo UTC+7 áp dụng cho cả sáu nền tảng, thẻ tổng, biểu đồ ngày và top bài. Toàn thời gian vẫn giữ nguyên. Bài không cung cấp ngày đăng được giữ ở nhóm riêng.
- Bảng/biểu đồ tháng tính theo ngày đăng; tổng tương tác/lượt xem là số hiện biết của những bài đăng tháng đó, không phải tương tác phát sinh đúng trong tháng.
- monthlyChanges lưu biến động ròng theo tháng quét, chỉ so sánh cùng bài khi cả hai giá trị hợp lệ; không tính lượt xem/like tích lũy của bài mới phát hiện vào mức tăng. Không suy diễn tăng trưởng lịch sử trước khi bật tính năng. Có thể giảm do hiệu chỉnh số liệu nền tảng.
- Threads mới bật includeViews, giới hạn 10 bài/từ khóa, không yêu cầu chi tiết người đăng; dedupe bằng shortcode để khớp cả Actor cũ.
- Workflow chạy tay có thể chọn riêng nền tảng để thử mà không quét lại năm nền tảng còn lại.
