// 複製圖片：點「複製圖片」會把這張圖放進剪貼簿（PNG），之後可以直接貼到聊天或文件裡。
// 需要瀏覽器支援 Clipboard API（手機的 Safari / Chrome 大多支援，要是網站是 https）。
(function () {
  // 底部的提示條（和表格存檔用的是同一個）
  function say(msg, kind) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.className = "toast show " + (kind || "");
    clearTimeout(say.timer);
    say.timer = setTimeout(function () { toast.className = "toast"; }, kind === "error" ? 4000 : 1800);
  }

  function imageToPngBlob(url) {
    return fetch(url, { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.blob();
      })
      .then(function (blob) { return createImageBitmap(blob); })
      .then(function (bitmap) {
        var canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        return new Promise(function (resolve, reject) {
          canvas.toBlob(function (out) {
            if (out) resolve(out); else reject(new Error("無法轉成 PNG"));
          }, "image/png");
        });
      });
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-copy-image]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();

    var label = btn.textContent;
    var url = btn.getAttribute("data-copy-image");
    var restore = function () {
      setTimeout(function () { btn.disabled = false; btn.textContent = label; }, 1800);
    };

    if (!navigator.clipboard || typeof window.ClipboardItem === "undefined") {
      btn.textContent = "這個瀏覽器不能複製，長按圖片也可以喵";
      say("這個瀏覽器不能複製，長按圖片也可以喵", "error");
      restore();
      return;
    }

    btn.disabled = true;
    btn.textContent = "複製中…";
    // 把 Promise 直接交給 ClipboardItem，這樣手機瀏覽器也認得這次點擊
    navigator.clipboard.write([new ClipboardItem({ "image/png": imageToPngBlob(url) })])
      .then(function () {
        btn.textContent = "已複製喵";
        say("已複製到剪貼簿", "ok");
      })
      .catch(function () {
        btn.textContent = "複製失敗，長按圖片也可以喵";
        say("複製失敗，長按圖片也可以喵", "error");
      })
      .then(restore);
  });
})();
