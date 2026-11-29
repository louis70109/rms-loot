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

  // 把一列借還紀錄畫成一張 PNG 放進剪貼簿（有圖片的話順便畫第一張縮圖）
  var ROW_W = 720, PAD = 28, THUMB = 200, LINE = 26, GAP = 14;
  var FONT = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif";

  function wrapText(ctx, text, maxW) {
    var out = [], line = "";
    String(text || "").split("").forEach(function (ch) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; }
      else line += ch;
    });
    out.push(line);
    return out;
  }

  function rowFields(d) {
    return [
      ["方向", d.direction], ["對象", d.counterpart], ["裝備", d.item],
      ["數量", d.quantity], ["日期", d.date], ["狀態", d.status], ["備註", d.note]
    ].filter(function (f) { return f[1] && String(f[1]).trim(); });
  }

  function loadBitmap(url) {
    if (!url) return Promise.resolve(null);
    return fetch(url, { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.blob() : null; })
      .then(function (b) { return b ? createImageBitmap(b) : null; })
      .catch(function () { return null; });
  }

  function rowToPngBlob(d, thumbUrl) {
    return Promise.all([loadBitmap(thumbUrl), document.fonts ? document.fonts.ready : null]).then(function (res) {
      var bitmap = res[0];
      var fields = rowFields(d);
      var measure = document.createElement("canvas").getContext("2d");
      var textW = ROW_W - PAD * 2 - (bitmap ? THUMB + GAP : 0);
      var blocks = fields.map(function (f) {
        measure.font = "700 22px " + FONT;
        var value = String(f[1]).replace(/[\t\r\n]+/g, " ");
        return { label: f[0], lines: wrapText(measure, value, textW - 80) };
      });
      var textH = blocks.reduce(function (sum, b) { return sum + b.lines.length * LINE + GAP; }, 0);
      var thumbH = bitmap ? THUMB : 0;
      var height = PAD * 2 + Math.max(textH, thumbH, LINE);

      var canvas = document.createElement("canvas");
      canvas.width = ROW_W; canvas.height = height;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff6dc"; ctx.fillRect(0, 0, ROW_W, height);
      ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, ROW_W - 6, height - 6);

      var y = PAD + LINE;
      blocks.forEach(function (b) {
        ctx.font = "400 18px " + FONT; ctx.fillStyle = "#7a5a32";
        ctx.fillText(b.label, PAD, y);
        ctx.font = "700 22px " + FONT; ctx.fillStyle = "#3a2410";
        b.lines.forEach(function (ln, i) { ctx.fillText(ln, PAD + 80, y + i * LINE); });
        y += b.lines.length * LINE + GAP;
      });
      if (bitmap) {
        var side = Math.min(bitmap.width, bitmap.height);
        ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
                      ROW_W - PAD - THUMB, PAD, THUMB, THUMB);
        ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 3;
        ctx.strokeRect(ROW_W - PAD - THUMB, PAD, THUMB, THUMB);
      }
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (out) { if (out) resolve(out); else reject(new Error("無法產生圖片")); }, "image/png");
      });
    });
  }

  document.addEventListener("click", function (e) {
    var rowBtn = e.target.closest && e.target.closest("[data-row-image]");
    if (rowBtn) {
      e.preventDefault();
      if (!navigator.clipboard || typeof window.ClipboardItem === "undefined") {
        say("這個瀏覽器不能複製圖片喵", "error");
        return;
      }
      var tr = rowBtn.closest("tr");
      var thumb = tr && tr.querySelector("img.loan-thumb");
      var thumbUrl = thumb ? thumb.getAttribute("src") : "";
      navigator.clipboard.write([new ClipboardItem({ "image/png": rowToPngBlob(rowBtn.dataset, thumbUrl) })])
        .then(function () { say("整列已複製成圖片", "ok"); })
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
