export default function Storefront() {
  return (
    <>
      <link rel="stylesheet" href="/ui/style.css" />
      <link rel="stylesheet" href="/ui/shop.css" />
      <div id="food-shop">
        <div className="boot">
          <img src="/mark.svg" alt="" width="48" height="48" />
          <strong>Kho thực phẩm</strong>
          <span>Đang mở cửa hàng…</span>
        </div>
      </div>
      <script type="module" src="/ui/shop.js"></script>
    </>
  );
}
