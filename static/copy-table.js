// 表格複製：
// 1. 點一格（不是輸入框、按鈕、連結）就複製那一格的內容。
// 2. 每個欄位標題旁邊有「⧉」，點了就把整欄複製成一行一個值。
// 可編輯的格子（有輸入框的）取輸入框裡的值；點擊不影響原本的編輯與展開。
(function () {
  function say(msg, kind) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.className = "toast show " + (kind || "");
    clearTimeout(say.timer);
    say.timer = setTimeout(function () { toast.className = "toast"; }, kind === "error" ? 4000 : 1800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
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

  // 一格的文字：輸入框取值，勾選框取 ✓，其他取文字
  function cellText(td) {
    var input = td.querySelector("input:not([type=hidden]), select, textarea");
    if (input) {
      if (input.type === "checkbox") return input.checked ? "✓" : "";
      return (input.value || "").trim();
    }
    // 按鈕（例如「複製圖片」）不算文字；圖片就取它的網址
    var clone = td.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll("button, img"), function (el) { el.remove(); });
    var parts = [(clone.textContent || "").replace(/\s+/g, " ").trim()];
    Array.prototype.forEach.call(td.querySelectorAll("img"), function (img) { var url = img.getAttribute("data-copy-url") || img.src; if (url) parts.push(url); });
    return parts.filter(Boolean).join(" ");
  }

  var INTERACTIVE = "input, select, textarea, button, a, label, form";

  function isDataRow(tr) {
    // 「還沒有紀錄」那種跨欄的提示列不算資料
    return tr.cells.length > 1 || (tr.cells.length === 1 && tr.cells[0].colSpan === 1);
  }

  // 點一格：複製那一格（不在按鈕、連結、輸入框上，也不在可展開的列上）
  document.addEventListener("click", function (e) {
    var td = e.target.closest && e.target.closest("td");
    if (!td || e.target.closest(INTERACTIVE)) return;
    var tr = td.parentElement;
    if (tr.classList.contains("payout-row") || tr.classList.contains("detail-row")) return;
    if (td.colSpan > 1) return;
    var text = cellText(td);
    if (!text) return;
    copyText(text)
      .then(function () { say("已複製：" + (text.length > 30 ? text.slice(0, 30) + "…" : text), "ok"); })
      .catch(function () { say("複製失敗，請再試一次", "error"); });
  });

  // 欄位標題旁加「⧉」：整欄複製
  function addColumnButtons() {
    document.querySelectorAll("table").forEach(function (table) {
      var head = table.tHead && table.tHead.rows[0];
      if (!head) return;
      Array.prototype.forEach.call(head.cells, function (th, index) {
        if (th.querySelector(".copy-col") || !th.textContent.trim()) return;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "copy-col";
        btn.title = "複製整欄";
        btn.setAttribute("aria-label", "複製整欄：" + th.textContent.trim());
        btn.textContent = "⧉";
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var lines = [];
          Array.prototype.forEach.call(table.tBodies, function (body) {
            Array.prototype.forEach.call(body.rows, function (tr) {
              if (!isDataRow(tr) || tr.classList.contains("detail-row")) return;
              var td = tr.cells[index];
              if (td) lines.push(cellText(td));
            });
          });
          var text = lines.join("\n");
          if (!text.trim()) { say("這一欄沒有內容", "error"); return; }
          copyText(text)
            .then(function () { say("已複製整欄（" + lines.length + " 行）", "ok"); })
            .catch(function () { say("複製失敗，請再試一次", "error"); });
        });
        th.appendChild(btn);
      });
    });
  }

  addColumnButtons();
})();
