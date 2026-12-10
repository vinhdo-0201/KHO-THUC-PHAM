# Kho thực phẩm

[Cửa hàng trực tuyến Kho thực phẩm Vinh Đỗ](https://vinhdo0201.kh-ng-gian-l-1704.chatgpt.site/) · [Danh mục và giá bán](https://vinhdo0201.kh-ng-gian-l-1704.chatgpt.site/thuc-pham)

Website **bán thực phẩm trực tuyến bằng phần mềm doanh nghiệp** với gian hàng cho khách và khu quản trị cho nhân viên. Dự án sử dụng HTML, CSS, JavaScript, máy chủ Node.js và cơ sở dữ liệu SQLite. Phông chữ và biểu tượng được đóng gói để có thể chạy khi ngắt Internet.

## Chạy trong VS Code

1. Cài Node.js 24 LTS hoặc Node.js từ 22.13 có hỗ trợ `node:sqlite`.
2. Mở thư mục mã nguồn trong VS Code, sau đó mở **Terminal → New Terminal**.
3. Chạy `node local/server.mjs` và mở `http://localhost:3000`. Bản này dùng SQLite tích hợp trong Node.js.
4. Chạy `node --test test/business.test.mjs` để kiểm tra các nghiệp vụ bằng cơ sở dữ liệu trong bộ nhớ.

Lần chạy đầu tiên tạo dữ liệu minh họa cho hai kho. Để bắt đầu với kho trống, chạy `node local/server.mjs --cua-hang-moi`. Dữ liệu kho trống được lưu riêng trong `data-cua-hang`. Biến môi trường `PORT` dùng để đổi cổng, còn `KHO_THUC_PHAM_DATA` dùng để chọn thư mục dữ liệu.

## Cửa hàng thực phẩm và xử lý đơn trực tuyến

Trang chính là gian hàng thực phẩm. Tìm kiếm hoặc lọc theo nhóm, chọn thực phẩm, thêm vào giỏ rồi nhập thông tin giao hàng. Khách phải đăng nhập tài khoản cửa hàng để đặt đơn, dù chọn COD hay ví. Khách xem trạng thái ở **Đơn của tôi** trên thiết bị đã đặt. Bản mẫu phục vụ trình diễn học phần.

Mở **Quản trị doanh nghiệp** ở cuối trang hoặc truy cập `/quan-tri`. Trong **Đơn trực tuyến**, nhấn mã đơn, xác nhận chuẩn bị hàng, sau đó ghi nhận **Đã giao và thu tiền**. Khi đặt hàng, hệ thống giữ lượng hàng khả dụng. Khi giao xong, hệ thống tạo phiếu bán, trừ tồn và ghi doanh thu đúng một lần. Hủy trước khi giao sẽ trả lượng đã giữ về kho khả dụng. Khách chỉ xem được dữ liệu hàng hóa công khai và đơn của mình thông qua mã theo dõi riêng.

## Thử trọn một quy trình

1. **Sản phẩm → Thêm sản phẩm**. Nhập SKU `DEMO-01`, tên *Mì gạo*, đơn vị *gói*, giá nhập tham khảo 10.000 ₫, giá bán 18.000 ₫, tồn tối thiểu 3.
2. **Nhập hàng → Tạo phiếu nhập**. Chọn nhà cung cấp, kho trung tâm và nhập 10 gói với giá 10.000 ₫. Ghi sổ. Thẻ kho tăng 10, giá trị tồn tăng 100.000 ₫.
3. **Bán hàng → Tạo đơn bán**. Chọn khách hàng, cùng kho, bán 4 gói. Nhập 50.000 ₫ vào ô khách thanh toán rồi ghi sổ. Đơn có giá trị 72.000 ₫, còn phải thu 22.000 ₫, kho còn 6 gói.
4. Mở chi tiết đơn, **Ghi thanh toán** 22.000 ₫. Xem lịch sử thu và **In phiếu**. Khi khách trả cả đơn, chọn **Trả hàng**, giữ số lượng 4 rồi nhập lý do. Hệ thống cộng lại 4 gói, hoàn 72.000 ₫ và ghi chứng từ trả hàng.
5. **Tồn kho → Chuyển kho** để chuyển giữa hai địa điểm. **Kiểm kê** ghi nhận số thực đếm. **Thẻ kho** hiển thị từng biến động.
6. **Báo cáo** chọn khoảng ngày, kiểm tra doanh thu, lợi nhuận gộp và xuất CSV. Phạm vi kho ở thanh bên áp dụng cho tổng quan, chứng từ, kho và báo cáo.

## Nghiệp vụ

- Sản phẩm có mã SKU duy nhất, danh mục, đơn vị, giá bán, giá nhập tham khảo, mức tồn tối thiểu và trạng thái kinh doanh. Danh mục mới có thể nhập ngay trên biểu mẫu sản phẩm. Mã hàng đã phát sinh lịch sử có thể ngừng bán.
- Đơn bán và phiếu nhập hỗ trợ nhiều dòng, lưu nháp, sửa nháp, hủy nháp, ghi sổ và in. Lưu nháp chưa thay đổi tồn kho. Chứng từ đã ghi sổ khóa dòng hàng.
- Có thể ghi nhận trả đủ, trả một phần hoặc ghi nợ. Khoản thu/chi gắn với từng chứng từ và đối tác. Khách lẻ cần thanh toán đủ. Cho phép trả từng sản phẩm, nhiều lần hoặc toàn bộ đơn. Hàng được nhận lại ở đúng kho bán. Giá trị trả sau chiết khấu cấn trừ công nợ trước, phần dư được hoàn cho khách. Giá vốn và chiết khấu được phân bổ theo số lượng đã trả.
- Giá vốn xuất theo bình quân di động của từng sản phẩm tại từng kho. Chuyển kho bảo toàn tổng giá trị. Nhập kho lấy đơn giá thực tế trên phiếu. Số dư được tính từ sổ biến động. Ngày nghiệp vụ theo giờ Việt Nam.
- Doanh thu thuần lấy doanh số sau chiết khấu trừ giá trị trả lại trong kỳ. Lợi nhuận gộp trừ thêm giá vốn đã ghi nhận. Công nợ được tách với doanh thu. Phiếu in là chứng từ quản trị nội bộ.
- Chống bán âm, chặn SKU trùng, kiểm tra lại tồn khi ghi sổ. Mỗi thao tác ghi có mã riêng, giúp việc gửi lại cùng yêu cầu chỉ tạo một chứng từ. Cơ sở dữ liệu ghi các dòng chứng từ, công nợ và biến động trong cùng giao dịch.
- Quản trị viên quản lý toàn bộ. Nhân viên bán hàng quản lý đơn bán, khách hàng, thu nợ và trả hàng. Nhân viên kho quản lý nhập hàng, nhà cung cấp, chi nợ, sản phẩm, chuyển kho và kiểm kê. Máy chủ kiểm tra quyền và giới hạn dữ liệu trả về.

## Tài khoản và dữ liệu

Mở **Quản trị → Thiết lập tài khoản quản trị** để đặt email, họ tên và mật khẩu đầu tiên trên máy. Từ đó các phiên mới cần đăng nhập. Quản trị viên thêm hoặc khóa nhân viên ngay trên màn hình Quản trị. Dữ liệu mẫu được giữ lại khi bật đăng nhập.

SQLite lưu dữ liệu tại `data/kho-thuc-pham.sqlite`. Để sao lưu, dừng máy chủ và sao chép toàn bộ thư mục `data`. Để phục hồi, dừng ứng dụng và khôi phục thư mục này từ bản sao. Trang web được triển khai trực tuyến dùng danh tính ChatGPT và kho dữ liệu riêng với máy chạy VS Code.

## Cấu trúc mã

| Đường dẫn | Chức năng |
| --- | --- |
| public/index.html, public/ui/ | Giao diện tiếng Việt, biểu đồ, bộ lọc, biểu mẫu và in chứng từ |
| core/business.mjs, core/model.mjs | Quy tắc bán hàng, kho, định giá, công nợ và phân quyền thao tác |
| core/repository.mjs | Giao dịch nguyên tử, kiểm tra phiên bản và chống ghi trùng |
| core/auth.mjs, core/api.mjs | Đăng nhập, phiên làm việc, phân quyền và API |
| core/seed.mjs | Dữ liệu minh họa ban đầu |
| drizzle/0000_machkho.sql | Lược đồ quan hệ SQLite, khóa ngoại và chỉ mục |
| local/server.mjs, local/sqlite.mjs | Máy chủ HTTP và kết nối SQLite |
| test/business.test.mjs | Kiểm thử quy trình nghiệp vụ và API |

Các bảng chính gồm warehouses, products, partners, documents, lines, movements, payments, staff, sessions và audit. Một chứng từ có nhiều dòng hàng, biến động kho và khoản thanh toán. Phiếu trả hàng tham chiếu đơn bán gốc.

Phông chữ Inter và Playfair Display sử dụng SIL Open Font License và biểu tượng Lucide sử dụng giấy phép trong thư mục public/ui. Dữ liệu, tên đối tác và giao dịch ban đầu đều là dữ liệu minh họa.


## Phiên bản triển khai

Bản triển khai sử dụng Vinext và Cloudflare D1, cùng mô hình nghiệp vụ và cùng giao diện với bản Node.js chạy trong VS Code. Cấu hình bộ lưu trữ nằm trong `.openai/hosting.json`. Lược đồ trong `drizzle/` được triển khai trước Worker. Phiên bản lưu trữ trực tuyến sử dụng danh tính ChatGPT. Chủ cửa hàng quản lý quyền sử dụng phần mềm qua **Quản trị**.

Trong kho nguồn triển khai, chạy `node local/server.mjs` để dùng SQLite, hoặc tải gói VS Code trong giao diện để sử dụng các lệnh npm của bản độc lập.

## Tài khoản khách và ví cửa hàng

Chọn **Đăng nhập → Đăng ký** để tạo tài khoản khách. Mục **Ví của tôi** hiển thị số dư, mã QR chuyển khoản, yêu cầu nạp và lịch sử thu chi. Đơn hàng gắn với tài khoản xuất hiện trên các thiết bị sau khi đăng nhập. Đơn thanh toán bằng ví được trừ tiền khi đặt và hoàn ví khi hủy trước khi giao.

Quản trị viên mở **Ví và nạp tiền** để kết nối tài khoản ngân hàng đã liên kết SePay bằng token có quyền đọc tài khoản và giao dịch. Khi có yêu cầu chờ, trang cửa hàng kiểm tra giao dịch khoảng 20 giây một lần trong lúc khách đang mở trang. Khi khách quay lại, hệ thống tiếp tục đối soát. Cửa hàng chỉ cộng ví khi khớp tiền vào, ngân hàng, số tài khoản, số tiền và mã nạp. Mỗi giao dịch ngân hàng chỉ cộng tiền một lần.

Bản chạy trên Sites dùng danh tính ChatGPT đã xác minh cho tài khoản quản trị được chỉ định. Liên kết kích hoạt riêng gắn với đúng email chủ tài khoản. Tài khoản khách không có quyền truy cập quản trị.

## Quản trị tài khoản khách

Trên gian hàng, **Đăng ký** tạo tài khoản khách và đăng nhập ngay. Khách có thể chọn sản phẩm trước. Khi đặt hàng, cửa hàng yêu cầu đăng nhập và mở lại bước giao hàng với giỏ đã chọn. Máy chủ kiểm tra phiên đăng nhập cho cả COD và thanh toán ví.

Trong **Quản trị → Tài khoản khách**, quản trị viên có thể tìm kiếm, lọc tài khoản, xem các đơn của từng khách, số đơn và giá trị đã giao. Khóa tài khoản sẽ kết thúc các phiên của khách. Sau khi mở khóa, khách đăng nhập lại bằng mật khẩu hiện tại. Nhật ký quản trị lưu các thay đổi này.

Tài khoản quản trị riêng của bản triển khai sử dụng tên **admin**. Đăng nhập tại `/quan-tri` bằng danh tính ChatGPT của chủ tài khoản trên Sites. Mật khẩu và thông tin khởi tạo của bản triển khai được giữ ngoài mã nguồn công khai. Cơ sở dữ liệu trên máy riêng có thể tạo quản trị viên qua mục thiết lập của bản chạy cục bộ.

## Bản nâng cấp gian hàng và đăng nhập quản trị

- Đăng nhập tại `/quan-tri` bằng email và mật khẩu của cửa hàng; không chuyển hướng sang ChatGPT để xác thực ứng dụng. Tài khoản khách vẫn tách riêng. Phiên quản trị có hạn 8 giờ, lưu cookie HttpOnly, và giới hạn thử sai.
- Không lưu email/mật khẩu quản trị trong mã công khai. Đặt `KTP_ADMIN_EMAIL` và `KTP_ADMIN_PASSWORD` bằng môi trường riêng; chạy `node local/configure-admin.mjs` để sinh cấu hình chứa digest email và verifier PBKDF2 trong `.sites-runtime/shop-owner.json` (đã gitignore). Khởi động lại server local. Bản hosted cần cấu hình riêng `KTP_ADMIN_PROFILE` bằng nội dung tệp này hoặc tệp riêng của build Sites, rồi triển khai lại. Đổi cấu hình sẽ thu hồi phiên quản trị cũ. Không đăng cấu hình hoặc mật khẩu lên GitHub. Dùng mật khẩu mạnh và khác tài khoản email thật.
- Sáu SKU thịt tươi/thịt hộp được bổ sung theo migration danh mục phiên bản 5, giữ nguyên SKU và chứng từ cũ. Giá là dữ liệu minh họa, tồn mở đầu bằng 0; nhập hàng thực tế trong Quản trị để mở bán. Có thể tải ảnh riêng qua chỉnh sửa sản phẩm; khi chưa có ảnh, gian hàng dùng biểu tượng minh họa.
- Những mô tả về xác thực quản trị bằng ChatGPT trong các mục cũ của README chỉ áp dụng cho phiên bản trước nâng cấp. Các tài khoản nhân viên cục bộ vẫn dùng cơ chế tài khoản SQLite riêng.
