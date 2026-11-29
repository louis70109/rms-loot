// 剪貼簿：「複製圖片」把圖片（PNG）放進剪貼簿；「複製到剪貼簿」把一列文字（Tab 分隔）放進剪貼簿。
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

  // 把一列文字（用 Tab 分隔）複製到剪貼簿，貼到試算表會自動分欄
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    // 舊瀏覽器：用隱藏的文字框加選取
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand && document.execCommand("copy");
    document.body.removeChild(ta);
    return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
  }

  document.addEventListener("click", function (e) {
    var row = e.target.closest && e.target.closest("[data-copy-row]");
    if (row) {
      e.preventDefault();
      var d = row.dataset;
      var line = [d.direction, d.counterpart, d.item, d.quantity, d.date, d.status, d.note]
        .map(function (v) { return (v || "").replace(/[\t\r\n]+/g, " "); })
        .join("\t");
      copyText(line)
        .then(function () { say("已複製到剪貼簿", "ok"); })
        .catch(function () { say("複製失敗，請再試一次", "error"); });
      return;
    }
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
