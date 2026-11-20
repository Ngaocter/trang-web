# Hướng dẫn sử dụng

## Đăng nhập

1. Mở địa chỉ web do IT cung cấp.
2. Nhập email và mật khẩu tài khoản được quản trị viên cấp.
3. Chọn **Đăng nhập**. Phiên trình duyệt kết thúc sau tối đa 8 giờ; chọn **Đăng xuất** trong menu hồ sơ để kết thúc sớm.
4. Trong menu hồ sơ, chọn **Đổi mật khẩu** để cập nhật mật khẩu hiện tại. Mật khẩu mới cần ít nhất 12 ký tự, gồm chữ hoa, chữ thường, số và ký hiệu.

## Tạo tài khoản nhân viên

1. Đăng nhập bằng tài khoản **Quản trị viên** và mở mục **Nhân viên**.
2. Chọn **Tạo tài khoản**, nhập họ tên, email đăng nhập và mật khẩu ban đầu tối thiểu 12 ký tự (gồm chữ hoa, chữ thường, số và ký hiệu).
3. Chọn vai trò. Nhân viên kho và quản lý kho cần được gán một kho đang hoạt động; vai trò khác không gán kho.
4. Chọn **Tạo tài khoản**. Email trùng sẽ bị từ chối. Tài khoản mới và người tạo được ghi vào nhật ký hoạt động.
5. Gửi thông tin đăng nhập cho nhân viên qua kênh an toàn. Không gửi mật khẩu qua chat/email không bảo mật.
6. Quản trị viên có thể ngừng/kích hoạt tài khoản tại cột **Thao tác**. Không thể ngừng tài khoản đang đăng nhập hoặc quản trị viên hoạt động cuối cùng.

## Dashboard và điều hướng

- Menu bên trái mở các khu vực sản phẩm, kho, nhà cung cấp, khách hàng, chứng từ, tồn kho, báo cáo và nhật ký.
- Dashboard tải chỉ số và chứng từ gần đây từ cơ sở dữ liệu; khi có lỗi kết nối, thông báo lỗi và nút thử lại sẽ xuất hiện.
- Dùng ô tìm kiếm trên thanh tiêu đề để lọc dữ liệu ở màn hình hiện tại.
- Trong **Báo cáo luân chuyển**, chọn khoảng 7, 30, 90 hoặc 365 ngày; khoảng thời gian được thêm vào tên tệp khi xuất.
- Ở màn hình đăng nhập, chọn **Quên mật khẩu?**, nhập email và dùng liên kết một lần được gửi tới hộp thư trong vòng 30 phút. Nếu email không đến, liên hệ quản trị viên hệ thống.
- Danh mục hỗ trợ thêm, sửa, ngừng hoạt động/kích hoạt lại theo quyền. Tồn kho, báo cáo và nhật ký hiển thị dữ liệu từ SQL Server.
- Tên và vai trò trên menu tài khoản lấy từ hồ sơ đang đăng nhập. Trong danh sách chứng từ, chọn biểu tượng xem chi tiết để kiểm tra kho, lý do, trạng thái và các dòng sản phẩm.
- Có thể xuất danh sách/báo cáo ra tệp `.xlsx` hoặc CSV UTF-8 để mở bằng Excel.

## Tạo và duyệt chứng từ

1. Mở **Phiếu nhập**, **Phiếu xuất**, **Chuyển kho** hoặc **Kiểm kê**, chọn **Tạo phiếu**.
2. Chọn kho, đối tác (nếu có), ghi lý do và thêm các sản phẩm/số lượng.
3. Phiếu mới ở trạng thái **Chờ duyệt**; tồn kho chưa thay đổi.
4. Quản lý kho hoặc quản trị viên kiểm tra phiếu rồi duyệt/từ chối bằng lý do. Phiếu xuất và chuyển kho bị từ chối nếu tồn khả dụng không đủ.
5. Khi duyệt thành công, SQL Server cập nhật tồn kho và ghi biến động trong cùng quy trình. Phiếu đã xử lý không được sửa trực tiếp; thực hiện điều chỉnh bằng chứng từ mới có lý do và người thực hiện.

Với phiếu kiểm kê, nhập số lượng đếm thực tế (có thể bằng 0); khi duyệt, hệ thống điều chỉnh tồn theo số đếm.

## Tài khoản ban đầu và khôi phục

IT tạo tài khoản quản trị đầu tiên bằng lệnh `npm run seed:admin -w backend` với các biến môi trường bootstrap. Không chia sẻ mật khẩu qua email/chat không an toàn. Khôi phục mật khẩu cần SMTP được cấu hình trong `backend/.env`; nếu dịch vụ gửi thư chưa sẵn sàng, liên hệ quản trị viên hệ thống.

> Đây là hướng dẫn cho các màn hình đã nối API. Việc nghiệm thu production vẫn cần kiểm thử tích hợp theo từng vai trò và từng kho, cùng kiểm thử sao lưu/khôi phục và vận hành.
