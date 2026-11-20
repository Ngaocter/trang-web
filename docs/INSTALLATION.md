# Tài liệu cài đặt

## Môi trường

- Node.js 22+ và npm 10+
- SQL Server 2019+ (hoặc Azure SQL tương thích)
- SQL login riêng cho ứng dụng hoặc Windows Authentication trong môi trường phát triển

## Cài đặt cơ sở dữ liệu

1. Chạy `database/schema.sql` bằng SSMS hoặc:

   ```powershell
   sqlcmd -S localhost -E -b -i database\schema.sql
   ```

   Lệnh trên dùng Windows Authentication; thay `-E` bằng `-U <login>` khi dùng SQL Authentication.
2. Script tạo database `WarehouseManagement`, bảng, chỉ mục, stored procedure đánh số chứng từ và trigger cập nhật tồn kho. Cơ sở dữ liệu cũng kiểm tra vai trò-kho của tài khoản và thông tin duyệt chứng từ. Script là bootstrap một lần; không chạy lại để nâng cấp một database đang có dữ liệu.
3. Với database đã cài từ phiên bản trước, chạy `database/migrations/001_password_reset_tokens.sql` trong database `WarehouseManagement`; không chạy lại `schema.sql`. Database mới đã có sẵn các cấu trúc này. Migration thêm version phiên đăng nhập và bảng lưu hash token khôi phục.
4. Tạo login/user SQL riêng, chạy `database/permissions.sql`, rồi thêm database user vào role bằng `ALTER ROLE wms_app ADD MEMBER [ten_user]`. Script cấp quyền cập nhật giới hạn trên tài khoản cho đăng nhập, đổi mật khẩu, bật/tắt tài khoản và quyền tối thiểu cho token khôi phục. Không dùng `sa` hoặc quyền `db_owner` cho API trong production.

## Cấu hình và chạy

1. Tại thư mục gốc:

   ```powershell
   npm install
   Copy-Item backend\.env.example backend\.env
   ```

2. Điền `DB_SERVER`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD`; tạo `JWT_SECRET` ngẫu nhiên đủ 32 ký tự trở lên. Cấu hình `APP_BASE_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` và `MAIL_FROM` để bật khôi phục mật khẩu; không commit thông tin SMTP. Với SQL Server Express dùng Windows Authentication, đặt `DB_TRUSTED_CONNECTION=true`, `DB_SERVER=localhost`, `DB_INSTANCE=SQLEXPRESS`; cài đặt Windows Authentication cần `msnodesqlv8` và ODBC Driver for SQL Server. Backend sẽ chạy truy vấn SQL với quyền Windows của tài khoản khởi chạy nó; không dùng tài khoản `sysadmin` cho môi trường chia sẻ/production. Đặt `DB_ENCRYPT=true` trong production. Chỉ bật `DB_TRUST_SERVER_CERTIFICATE=true` cho môi trường phát triển được kiểm soát.
3. Tạo tài khoản quản trị bằng biến môi trường tạm thời trong PowerShell:

   ```powershell
   $env:BOOTSTRAP_ADMIN_EMAIL = "admin@example.com"
   $env:BOOTSTRAP_ADMIN_PASSWORD = "<mật khẩu ngẫu nhiên ít nhất 14 ký tự>"
   $env:BOOTSTRAP_ADMIN_NAME = "Quản trị hệ thống"
   npm run seed:admin -w backend
   Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_PASSWORD, Env:BOOTSTRAP_ADMIN_NAME
   ```

4. Chạy `npm run build`, sau đó `npm run dev`. Truy cập `http://localhost:5173`.
5. Kiểm tra API/SQL bằng `http://localhost:4000/api/health`.

## Triển khai

Build bằng `npm run build`; chạy API đã build bằng `npm run start -w backend`. Phục vụ thư mục `frontend/dist` qua web server HTTPS và cấu hình reverse proxy `/api` tới API. Quản lý `.env` bằng secret manager, giới hạn CORS theo domain thật, cấu hình backup/restore và giám sát log trước khi đưa vào sử dụng. Không đưa `.env`, thông tin đăng nhập, hoặc dữ liệu doanh nghiệp vào Git.

## Xử lý sự cố

- **API không kết nối SQL:** kiểm tra SQL Server service, TCP/IP, firewall, tên instance/port, quyền login và các biến `DB_*`.
- **Không đăng nhập được:** xác nhận tài khoản đã được bootstrap, `IsActive=1`, email đúng, đồng hồ máy chủ đồng bộ và `JWT_SECRET` có độ dài tối thiểu.
- **Vite không gọi được API:** chạy cả hai workspace bằng `npm run dev`, kiểm tra API cổng 4000 và `CORS_ORIGIN`.
- **SQL certificate error:** cài chứng thư SQL hợp lệ; không tắt xác minh chứng thư trong production.
