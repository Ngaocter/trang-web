# Báo cáo kiểm thử

## Môi trường kiểm thử

- Windows, Node.js 24.13.0, npm 11.6.2
- TypeScript strict mode
- SQL Server cục bộ trả trạng thái `connected` qua API health check

## Kết quả

| Kiểm thử | Kết quả | Ghi chú |
|---|---|---|
| `npm run build` | Đạt | Type-check và build backend TypeScript, frontend React/Vite |
| `npm test` | Đạt | 20 kiểm thử backend và frontend: validation tài khoản/chứng từ/khôi phục mật khẩu/token, định dạng XLSX và workbook rỗng |
| `GET /api/health` | Đạt | API báo `{"status":"ok","database":"connected"}` |
| `GET /` frontend | Đạt | Vite trả HTTP 200; trang đăng nhập tải trong browser |
| `npm audit --omit=dev` | Đạt | 0 lỗ hổng được báo cáo |
| Kiểm tra SQL Server cho thay đổi schema, migration và quyền | Chưa xác nhận | `sqlcmd -S localhost -E` không kết nối được; build và unit test không thực thi DDL, migration hoặc GRANT |
| `npm audit` đầy đủ | Chưa xác nhận | Lần chạy cuối không truy cập được registry.npmjs.org do lỗi DNS |
| CRUD, đổi mật khẩu, duyệt phiếu bằng tài khoản đăng nhập | Chưa chạy | Chưa có phiên kiểm thử được xác thực để thao tác dữ liệu |
| Giao diện theo vai trò và responsive E2E | Chưa chạy | Chưa xác minh các luồng sau đăng nhập ở từng vai trò/kích thước |
| Kiểm tra cấu trúc đầu ra `.xlsx` | Đạt | Kiểm tra ZIP, worksheet, filter, dữ liệu số, escape nội dung và workbook rỗng |
| Mở `.xlsx` trong Excel/LibreOffice | Chưa chạy | Chưa có ứng dụng bảng tính trong lượt kiểm thử này |

## Lệnh kiểm thử

```powershell
npm test
npm run build
npm audit
```

## Hạn chế và điều kiện nghiệm thu

Đây chưa phải báo cáo nghiệm thu production: authenticated SQL integration/E2E, kiểm thử đầu ra Excel, áp dụng migration/quyền SQL, backup/restore, kiểm thử đồng thời và giám sát vận hành còn phải bổ sung trước khi vận hành chính thức. SMTP và `APP_BASE_URL` phải được cấu hình để kiểm thử khôi phục mật khẩu thực tế; rate limiter mặc định lưu trạng thái trong tiến trình và cần shared store khi chạy nhiều API instance.
