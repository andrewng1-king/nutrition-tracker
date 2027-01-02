# Fitness Tracker

App theo dõi tập luyện cá nhân (1 người dùng), tiếng Việt, chạy local-first trên điện thoại:
buổi tạ, calisthenic, chạy bộ, đi bộ dốc, cân nặng và vòng eo.

Trước đây là app dinh dưỡng; phần ăn uống đã bỏ hẳn. Spec cũ còn ở
[nutrition-tracker-spec.md](nutrition-tracker-spec.md) để tham khảo.

## Chạy

```bash
npm install
npm run dev
```

| Lệnh | Việc |
|---|---|
| `npm run dev` | Dev server (port mặc định của Vite) |
| `npm run build` | Build production vào `dist/` |
| `npm run preview` | Xem thử bản build |
| `npm test` | Chạy unit test |

## Cài lên điện thoại

App là PWA. Deploy `dist/` lên bất kỳ static host nào (Vercel, Netlify, GitHub Pages, hoặc
`npx serve dist` trong mạng LAN), mở bằng trình duyệt điện thoại rồi **Add to Home Screen**.
Sau đó chạy offline được, không cần mạng để log.

**Cài đặt → Icon app** đổi icon giữa lime và đen, nhớ riêng từng máy. Icon trên tab đổi ngay; icon đã
nằm trên màn hình chính thì hệ điều hành giữ từ lúc cài. Trên iPhone phải thêm lại vào màn hình
chính, và bản thêm lại **bắt đầu trống**: tải backup hoặc đăng nhập đồng bộ trước khi xoá icon cũ.

## Dữ liệu

Dữ liệu nằm trong `localStorage` của trình duyệt và app chạy được hoàn toàn offline. Khi đã
cấu hình Supabase và đăng nhập (**Cài đặt → Đồng bộ Supabase**), mọi thay đổi được đồng bộ lên
Supabase theo kiểu local-first: ghi vào máy trước, có mạng thì đẩy lên. Cách cài từng bước ở
[SUPABASE.md](SUPABASE.md). Chưa cấu hình thì app chạy chỉ trên máy như trước, và vẫn nên
**Cài đặt → Tải file backup** định kỳ.

### Dữ liệu ăn uống của bản cũ

App không còn đọc hay hiển thị bữa ăn, món, mẫu bữa ăn và tiền ăn, nhưng **không xoá** chúng:
`entries` trong từng ngày và các trường trong `LegacyFoodData` (lib/types.ts) được mang theo
nguyên vẹn qua máy, file backup và Supabase. Muốn bỏ hẳn thì cần một bước dọn riêng.

## Cấu trúc

```
src/
  data/exercises.ts      danh sách bài có sẵn
  lib/types.ts           kiểu dữ liệu dùng chung
  lib/dates.ts           khoá ngày YYYY-MM-DD theo giờ địa phương
  lib/dayTypes.ts        nhãn ngày: chạy / tạ / nghỉ, cài đặt mặc định
  lib/run.ts             pace, kcal đốt, parse file GPX/TCX xuất từ Strava
  lib/walk.ts            kcal đốt khi đi bộ dốc
  lib/storage.ts         localStorage + export/import backup
  lib/lift.ts            volume, 1RM, dropset, bước nhảy kg, lần trước, buổi mẫu
  lib/today.ts           logic màn Hôm nay: gợi ý buổi, mục tiêu, trạng thái ngày, so lần trước
  lib/volume.ts          volume theo tuần / tháng / nhóm cơ
  lib/setRows.ts         dòng nhập set: tick, set chờ lưu, dựng từ log / kế hoạch / lần trước
  lib/draft.ts           bản nháp ô nhập set, sống qua lúc app bị tắt
  lib/rest.ts            đồng hồ nghỉ giữa set
  lib/playlist.ts        đọc link playlist Spotify
  lib/spotify.ts         đăng nhập Spotify và lệnh phát nhạc
  lib/readData.ts        đọc & kiểm tra dữ liệu từ máy, backup, Supabase
  lib/persistence.ts     ghi localStorage, báo khi không lưu / không đọc được
  lib/sync.ts            đồng bộ Supabase + đăng nhập bằng mã email
  lib/syncCore.ts        phần logic thuần của đồng bộ (gộp ngày, giải xung đột)
  lib/format.ts          định dạng tiếng Việt, tìm kiếm không dấu
  components/            sheet, popup, buổi tập, biểu đồ, icon
  screens/               Today, Training, History, Body, Settings (mở từ góc phải màn Hôm nay)
supabase/migrations/     SQL tạo bảng + RLS, chạy trong Supabase SQL Editor
```

## Màn Hôm nay

Một bảng điểm cho việc cần làm tiếp theo. Màu nền là loại ngày: lime = gym, xanh = chạy, cam =
calisthenic / Turbo, xám nhạt = nghỉ. Con số to là buổi trước, tập xong thì thành kết quả hôm nay.

- **Gợi ý buổi**: buổi mẫu có nhóm cơ chính nghỉ lâu nhất. Chưa có mẫu thì lấy các buổi gần đây.
  **Đổi buổi** để chọn buổi khác, chạy, calisthenic hoặc nghỉ.
- **Mục tiêu**: thêm 1 rep so với lần trước; đã chạm 12 rep thì lên một nấc tạ và lùi 2 rep.
- **Mục tiêu tuần** (số buổi) và ngày chạy chỉnh ở **Cài đặt**, nút góc phải.

## Màn Bài tập

Cùng kiểu bảng điểm với Hôm nay, mỗi loại một màu: gym, calisthenic, chạy bộ.

- **Con số to** là tổng của tuần này, tháng này hoặc tất cả: volume (kg), chạy bộ thì là km. Dòng
  dưới so với tuần / tháng trước **tới cùng thời điểm**, không phải cả kỳ.
- **Biểu đồ volume**: cột, đường, hoặc so với kỳ trước; xem tổng hay chia theo nhóm cơ. Bấm một
  nhóm để xem riêng nhóm đó, con số to đổi theo.
- **Các buổi đã tập / đã chạy** nằm dưới biểu đồ, bấm vào để xem lại.
- Nút dưới cùng mở buổi hôm nay, **Các bài** mở danh sách bài.

## Màn Lịch sử

- **Con số to** là số ngày đã tập trong 7 hoặc 30 ngày gần nhất, so với đúng ngần ấy ngày trước đó.
- **Lịch**: mỗi ngày một ô, tô theo loại tập (lime = gym, cam = calisthenic, xanh = chạy, xám nhạt =
  chỉ đi bộ). Ngày tập hai loại thì chia đôi ô.
- Bấm một ô hoặc một dòng để mở ngày đó ở màn Hôm nay.

## Màn Cơ thể

- **Con số to** là vòng eo lần đo gần nhất, chưa đo eo bao giờ thì là cân nặng.
- **Số đo hôm nay**: số mờ là lần đo trước, bấm ± để chỉnh từ đó hoặc bấm vào số để gõ. Chỉ lưu khi
  bấm **Lưu số đo**; ô còn mờ là chưa đo. Lưu cân nặng thì cân nặng trong **Cài đặt** đổi theo.
- **Hai đường** vòng eo và cân nặng trong 30 hoặc 90 ngày, chạm vào để đọc từng lần đo.

## Xoá bài không tập nữa

Tab **Bài tập → Các bài → Xoá bớt**, tick các bài rồi xoá; hoặc mở một bài và bấm **Xoá bài
này khỏi app**. Áp dụng cho cả bài có sẵn. Bài biến mất khỏi danh sách, buổi mẫu và gợi ý, còn các
buổi đã tập giữ nguyên số liệu. Lấy lại ở mục **Bài đã xoá** cuối danh sách.

## Buổi tập tạ

Trang buổi tập dùng chung bảng điểm với màn Hôm nay: nền lime cho tạ, cam cho calisthenic. Con số
to là tổng tạ buổi trước, rồi đổi thành tổng tạ đang lên kèm số kg còn thiếu. Nút màu ở đáy luôn là
việc kế tiếp: bài tiếp theo, hết bài thì đi bộ dốc, xong cả thì hoàn thành. **Hoàn thành** có sẵn
bên cạnh từ set đầu tiên.

- **Nhập set**: set đang tập là mảng màu lớn, ghi kèm số của đúng set đó lần
  trước. Kg và rep có nút − / +. Kg nhảy 2,5 mỗi lần bấm, đổi riêng cho từng bài ở **Sửa bài** (máy cáp nấc 5 kg, tạ đơn nhảy 2 kg…). Nhấn giữ thì số chạy liên tục.
- **Tick từng set**: tập xong set nào tick set đó, set đã tick vào log ngay. Bấm Lưu mà còn set
  đã điền chưa tick thì app hỏi tick hết hay chỉ giữ set đã tick.
- **Dropset**: bấm **Drop** trên set đang tập, kg gợi ý giảm ~20%. Cả chuỗi tính là một
  set, volume cộng mọi nấc, 1RM/top set chỉ đọc set chính.
- **Lặp lại buổi gần đây**: hôm nay chưa chọn gì thì trang buổi tập hiện ba buổi gần nhất.
  **Log sẵn** đưa các bài của buổi đó vào kế hoạch; set chỉ vào log khi được tick, nên bỏ bài giữa chừng
  không làm sai lịch sử.
- **Buổi mẫu**: log xong bấm **Lưu thành buổi mẫu** và đặt tên. Mẫu nhớ bài và số set, còn kg/rep
  lấy từ lần tập gần nhất mỗi khi dùng. Quản lý ở **Cài đặt → Buổi tập mẫu**.
- **Sửa buổi cũ**: tab **Bài tập** → **Các buổi đã tập** → bấm vào ngày cần sửa.
- **Tiến bộ từng bài**: con số % bên phải mỗi bài trong danh sách là buổi gần nhất so với buổi
  trước đó. Bấm vào mở biểu đồ theo thời gian: đổi 1RM / top set / volume, lọc 1T–6T–tất cả,
  vòng lime đánh dấu kỷ lục mới, chạm một điểm để xem set của buổi đó.
- **Bản nháp**: số đang gõ dở được lưu ngay trên máy (và đồng bộ nếu đã đăng nhập). App bị tắt
  giữa buổi thì lần mở sau hỏi *"Bạn đang tập dở …, tiếp tục không?"*.

## Nhạc tập

Dán link một playlist ở **Cài đặt → Nhạc tập** thì góc phải trang buổi tập và trang từng bài có biểu
tượng Spotify.

- **Chưa kết nối**: bấm là mở playlist trong app Spotify, tự bấm phát ở đó.
- **Đã kết nối** (cần Premium): bấm là phát. Đang phát thì bấm lần nữa để tạm dừng hoặc qua bài.
  Spotify phải đang mở hoặc chạy nền trên điện thoại; đang ngủ thì app đưa sang Spotify, quay lại
  là nhạc tự phát. Chỉ phát trên điện thoại đang cầm, không bật nhầm máy tính hay loa ở nhà.

Cách kết nối nằm ngay trong Cài đặt: tạo một app ở Spotify Dashboard, khai Redirect URI là địa chỉ
của app này, rồi dán Client ID. Đăng nhập theo PKCE nên không có secret. Token chỉ nằm trên máy, không
vào file backup hay Supabase, nên mỗi máy kết nối một lần; Spotify bắt kết nối lại sau 6 tháng.

## Buổi chạy bộ

Ngày chạy thì bấm **Nhập buổi chạy** ở màn Hôm nay (ngày khác: **Đổi buổi → Chạy bộ**) để nhập quãng đường, thời gian và độ cao —
hoặc nhập thẳng từ file Strava: mở activity trên Strava → menu ⋯ → **Export GPX**, chọn file.
File GPX/TCX được parse ngay trên máy (haversine cho quãng đường, timestamp cho thời gian,
lọc nhiễu GPS dưới 1m khi cộng độ cao). Không cần đăng nhập Strava, không gửi dữ liệu đi đâu.

Kcal đốt ước tính theo `km × kg × 1.03`.

## Ghi chú thiết kế

Font là **Be Vietnam Pro**, không phải Instrument Sans như bản tham chiếu: Instrument Sans
không có khối U+1EA0–U+1EF1 (ạ ế ộ ữ ậ ị…), chữ tiếng Việt sẽ rơi sang font hệ thống ngay
giữa từ. Be Vietnam Pro cùng kiểu geometric sans và phủ đủ tiếng Việt.

## Giữ an toàn cho dữ liệu

- **Số cũ đứng yên**: đổi cách tính của một bài (mỗi bên, từng tay, dụng cụ) hay cân lại chỉ áp dụng
  từ hôm nay. Buổi trước giữ cách tính và cân nặng lúc tập, ghi trong `LiftEntry.rules` / `bodyKg`.
- **Không lưu được** (bộ nhớ đầy): app báo ngay ở đầu màn, cho thử lưu lại hoặc tải backup.
- **Không đọc được dữ liệu trên máy**: bản gốc không bị ghi đè, đồng bộ tạm dừng; nạp backup hoặc lấy
  lại từ tài khoản.
- **Backup** được kiểm tra hết trước khi thay dữ liệu đang có; file hỏng thì không đổi gì.

## Quy ước dữ liệu

- Ngày lưu theo giờ địa phương (`YYYY-MM-DD`) — buổi tập lúc 23:00 vẫn thuộc ngày hôm đó.
