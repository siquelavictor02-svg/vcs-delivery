// VCS Delivery — integração com Supabase
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const STATUS_OPTIONS = ["Pendente", "Em andamento", "Concluído", "Cancelado"];

  const supabaseUrl = window.VCS_SUPABASE_URL;
  const supabaseKey = window.VCS_SUPABASE_PUBLISHABLE_KEY;

  if (!window.supabase || !supabaseUrl || !supabaseKey) {
    console.error("Configuração Supabase em falta. Verifique config.js e a ligação à biblioteca Supabase.");
    const notice = $("customerNotice");
    if (notice) {
      notice.textContent = "A aplicação não conseguiu carregar a ligação à base de dados. Tente novamente mais tarde.";
      notice.classList.add("show");
    }
    return;
  }

  const db = window.supabase.createClient(supabaseUrl, supabaseKey);
  const modal = $("adminModal");
  let currentOrders = [];

  function showNotice(element, message, isError = false) {
    element.textContent = message;
    element.classList.add("show");
    element.classList.toggle("error", isError);
  }

  function makeOrderCode() {
    return "VCS-" + Date.now().toString(36).toUpperCase();
  }

  $("adminOpen").addEventListener("click", () => {
    modal.classList.remove("hidden");
    $("loginView").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
    $("loginError").textContent = "";
  });

  $("closeAdmin").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.classList.add("hidden");
  });

  $("orderForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("sendOrderBtn");
    const notice = $("customerNotice");
    const data = Object.fromEntries(new FormData(form).entries());

    button.disabled = true;
    button.textContent = "A enviar...";
    notice.classList.remove("show");
    notice.classList.remove("error");

    const record = {
      codigo: makeOrderCode(),
      nome: String(data.customer).trim(),
      telefone: String(data.phone).trim(),
      servico: String(data.service).trim(),
      local_recolha: String(data.pickup).trim(),
      local_entrega: String(data.destination).trim(),
      detalhes: String(data.details || "").trim()
    };

    try {
      const { error } = await db.from("pedidos").insert([record]);
      if (error) throw error;

      showNotice(notice, `Pedido ${record.codigo} enviado com sucesso! A equipa VCS entrará em contacto para confirmar.`);
      form.reset();
    } catch (error) {
      console.error("Erro ao enviar pedido:", error);
      showNotice(notice, "Não foi possível enviar o pedido. Verifique a Internet e tente novamente. Se o problema continuar, contacte a VCS.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Enviar pedido";
    }
  });

  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("loginBtn");
    const errorBox = $("loginError");
    button.disabled = true;
    button.textContent = "A entrar...";
    errorBox.textContent = "";

    try {
      const email = $("adminEmail").value.trim();
      const password = $("adminPassword").value;
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;

      $("loginView").classList.add("hidden");
      $("dashboard").classList.remove("hidden");
      await loadOrders();
    } catch (error) {
      console.error("Erro de autenticação:", error);
      errorBox.textContent = "Não foi possível entrar. Confirme o e-mail e a palavra-passe do administrador.";
    } finally {
      button.disabled = false;
      button.textContent = "Entrar";
    }
  });

  $("logoutBtn").addEventListener("click", async () => {
    await db.auth.signOut();
    currentOrders = [];
    $("dashboard").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    $("adminPassword").value = "";
  });

  $("filterStatus").addEventListener("change", renderOrders);
  $("refreshBtn").addEventListener("click", loadOrders);

  async function loadOrders() {
    const list = $("ordersList");
    list.textContent = "A carregar pedidos...";
    $("adminNotice").classList.remove("show");

    try {
      const { data, error } = await db
        .from("pedidos")
        .select("id,codigo,nome,telefone,servico,local_recolha,local_entrega,detalhes,estado,criado_em")
        .order("criado_em", { ascending: false });

      if (error) throw error;
      currentOrders = data || [];
      renderOrders();
    } catch (error) {
      console.error("Erro ao consultar pedidos:", error);
      list.textContent = "Não foi possível carregar os pedidos. Confirme a ligação e as permissões do administrador no Supabase.";
    }
  }

  function renderOrders() {
    const filter = $("filterStatus").value;
    $("totalCount").textContent = currentOrders.length;
    $("pendingCount").textContent = currentOrders.filter((order) => order.estado === "Pendente").length;
    $("doneCount").textContent = currentOrders.filter((order) => order.estado === "Concluído").length;

    const shown = filter === "Todos"
      ? currentOrders
      : currentOrders.filter((order) => order.estado === filter);

    $("ordersList").innerHTML = shown.length
      ? shown.map((order) => `
        <article class="order">
          <div class="order-top">
            <div>
              <strong>${escapeHtml(order.codigo)} · ${escapeHtml(order.nome)}</strong>
              <small>${formatDate(order.criado_em)}</small>
            </div>
          </div>
          <p>
            <b>${escapeHtml(order.servico)}</b><br>
            Telefone: ${escapeHtml(order.telefone)}<br>
            Recolha: ${escapeHtml(order.local_recolha)}<br>
            Entrega: ${escapeHtml(order.local_entrega)}
            ${order.detalhes ? "<br>Detalhes: " + escapeHtml(order.detalhes) : ""}
          </p>
          <label for="status-${escapeHtml(order.codigo)}">Estado do pedido</label>
          <select id="status-${escapeHtml(order.codigo)}" class="status-select" data-code="${escapeHtml(order.codigo)}">
            ${STATUS_OPTIONS.map((status) => `<option value="${status}" ${order.estado === status ? "selected" : ""}>${status}</option>`).join("")}
          </select>
        </article>
      `).join("")
      : '<div class="empty">Ainda não existem pedidos para este filtro.</div>';

    document.querySelectorAll(".status-select").forEach((select) => {
      select.addEventListener("change", async () => {
        const code = select.dataset.code;
        const newStatus = select.value;
        select.disabled = true;
        try {
          const { error } = await db
            .from("pedidos")
            .update({ estado: newStatus })
            .eq("codigo", code);
          if (error) throw error;
          const order = currentOrders.find((item) => item.codigo === code);
          if (order) order.estado = newStatus;
          renderOrders();
        } catch (error) {
          console.error("Erro ao actualizar estado:", error);
          showNotice($("adminNotice"), "Não foi possível actualizar o estado do pedido. Tente novamente.", true);
          select.disabled = false;
        }
      });
    });
  }

  function formatDate(value) {
    if (!value) return "Data não disponível";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Data não disponível" : date.toLocaleString("pt-PT");
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  $("exportBtn").addEventListener("click", () => {
    const rows = [
      ["Código", "Data", "Cliente", "Telefone", "Serviço", "Recolha", "Destino", "Detalhes", "Estado"],
      ...currentOrders.map((order) => [
        order.codigo, order.criado_em, order.nome, order.telefone, order.servico,
        order.local_recolha, order.local_entrega, order.detalhes, order.estado
      ])
    ];
    const csv = rows.map((row) => row.map((value) => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(";")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "vcs-pedidos.csv";
    link.click();
    URL.revokeObjectURL(url);
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Service worker:", error));
    });
  }
})();
