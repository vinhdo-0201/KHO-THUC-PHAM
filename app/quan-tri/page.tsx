export const metadata = {title: 'Quản trị | Kho thực phẩm Vinh Đỗ', robots: {index: false, follow: false}};
export default function Home() {
  return (
    <>
      <link rel="stylesheet" href="/ui/style.css" />
      <div id="kho-thuc-pham">
        <div className="boot">
          <img src="/mark.svg" width="52" height="52" alt="" />
          <strong>Kho thực phẩm</strong>
          <span>Đang mở cửa hàng…</span>
        </div>
      </div>
      <script type="module" src="/ui/app.js"></script>
    </>
  );
}
