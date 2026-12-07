(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const db = window.supabase.createClient(
    window.VCS_SUPABASE_URL,
    window.VCS_SUPABASE_PUBLISHABLE_KEY
  );

  let orders = [];

  const statuses = [
    ["pendente", "Pendente"],
    ["aceite", "Aceite"],
    ["rejeitado", "Rejeitado"],
    ["em_andamento", "Em andamento"],
    ["concluido", "Concluído"]
  ];

  function notice(el, message, error = false) {
    el.textContent = message;
    el.classList.add("show");
    el.classList.toggle("error", error);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function date(value) {
    return value
      ? new Date(value).toLocaleString("pt-PT")
      : "Data indisponível";
  }

  // Recuperação da palavra-passe
  function showRecovery() {
    $("loginView").classList.remove("hidden");

    let box = $("recoveryView");

    if (!box) {
      box = document.createElement("section");
      box.id = "recoveryView";
      box.innerHTML = `
        <h2>Nova palavra-passe</h2>
        <p class="muted">Define uma nova palavra-passe para a administração.</p>
        <form id="recoveryForm">
          <label for="newPassword">Nova palavra-passe</label>
          <input id="newPassword" type="password" minlength="8" required>
          <label for="confirmPassword">Confirmar palavra-passe</label>
          <input id="confirmPassword" type="password" minlength="8" required>
          <button class="primary full" type="submit" id="recoveryBtn">
            Guardar nova palavra-passe
          </button>
        </form>
        <div id="recoveryMessage" class="notice"></div>
      `;
      $("loginView").appendChild(box);

      $("recoveryForm").addEventListener("submit", async e => {
        e.preventDefault();

        const password = $("newPassword").value;
        const confirm = $("confirmPassword").value;
        const btn = $("recoveryBtn");
        const msg = $("recoveryMessage");

        if (password.length < 8) {
          notice(msg, "A palavra-passe deve ter pelo menos 8 caracteres.", true);
          return;
        }

        if (password !== confirm) {
          notice(msg, "As palavras-passe não coincidem.", true);
          return;
        }

        btn.disabled = true;
        btn.textContent = "A guardar...";

        try {
          const { error } = await db.auth.updateUser({
            password
          });
          if (error) throw error;

          notice(msg, "Palavra-passe alterada com sucesso. Já podes entrar na administração.");
          $("loginForm").classList.remove("hidden");
          box.classList.add("hidden");
        } catch (err) {
          console.error(err);
          notice(msg, "Não foi possível alterar a palavra-passe. Pede um novo link de recuperação.", true);
        } finally {
          btn.disabled = false;
          btn.textContent = "Guardar nova palavra-passe";
        }
      });
    }

    $("loginForm").classList.add("hidden");
    box.classList.remove("hidden");
  }

  db.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      showRecovery();
    }
  });

  // Página do cliente
  $("orderForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const btn = $("sendOrderBtn");
    const msg = $("customerNotice");
    const data = Object.fromEntries(new FormData(form).entries());

    btn.disabled = true;
    btn.textContent = "A enviar...";

    try {
      const description = [
        "Serviço: " + data.service,
        data.details ? "Detalhes: " + data.details : ""
      ].filter(Boolean).join("\n");

      const { data: result, error } = await db
        .from("vcs_orders")
        .insert({
          customer_name: data.customer.trim(),
          customer_phone: data.phone.trim(),
          pickup_location: data.pickup.trim(),
          destination: data.destination.trim(),
          description,
          status: "pendente"
        })
        .select("order_number")
        .single();

      if (error) throw error;

      notice(msg, "Pedido " + result.order_number +
        " enviado com sucesso! A equipa VCS entrará em contacto.");
      form.reset();

    } catch (err) {
      console.error("Erro ao enviar pedido:", err);
      notice(msg, "Não foi possível enviar o pedido. Tente novamente.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Enviar pedido";
    }
  });

  // Administração
  $("adminOpen").addEventListener("click", () => {
    $("adminModal").classList.remove("hidden");
    $("loginView").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
  });

  $("closeAdmin").addEventListener("click", () =>
    $("adminModal").classList.add("hidden")
  );

  $("adminModal").addEventListener("click", e => {
    if (e.target === $("adminModal")) {
      $("adminModal").classList.add("hidden");
    }
  });

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();

    const btn = $("loginBtn");
    const msg = $("loginError");
    btn.disabled = true;
    btn.textContent = "A entrar...";
    msg.textContent = "";

    try {
      const { error } = await db.auth.signInWithPassword({
        email: $("adminEmail").value.trim(),
        password: $("adminPassword").value
      });

      if (error) throw error;

      $("loginView").classList.add("hidden");
      $("dashboard").classList.remove("hidden");
      await loadOrders();

    } catch (err) {
      console.error("Erro de acesso:", err);
      msg.textContent = "Não foi possível entrar. Verifica o e-mail e a palavra-passe e confirma se a conta tem acesso de administrador.";
    } finally {
      btn.disabled = false;
      btn.textContent = "Entrar";
    }
  });

  $("logoutBtn").addEventListener("click", async () => {
    await db.auth.signOut();
    orders = [];
    $("dashboard").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    $("adminPassword").value = "";
  });

  $("refreshBtn").addEventListener("click", loadOrders);
  $("filterStatus").addEventListener("change", renderOrders);

  async function loadOrders() {
    $("ordersList").textContent = "A carregar pedidos...";

    try {
      const { data, error } = await db
        .from("vcs_orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      orders = data || [];
      renderOrders();

    } catch (err) {
      console.error("Erro ao carregar pedidos:", err);
      $("ordersList").textContent =
        "Não foi possível carregar os pedidos. Confirma as permissões do administrador.";
    }
  }

  function renderOrders() {
    const filter = $("filterStatus").value;

    $("totalCount").textContent = orders.length;
    $("pendingCount").textContent =
      orders.filter(o => o.status === "pendente").length;
    $("doneCount").textContent =
      orders.filter(o => o.status === "concluido").length;

    const shown = filter === "Todos"
      ? orders
      : orders.filter(o => o.status === filter);

    $("ordersList").innerHTML = shown.length
      ? shown.map(o => `
        <article class="order">
          <div class="order-top">
            <strong>${escapeHTML(o.order_number)} · ${escapeHTML(o.customer_name)}</strong>
            <small>${date(o.created_at)}</small>
          </div>
          <p>
            Telefone: ${escapeHTML(o.customer_phone)}<br>
            Recolha: ${escapeHTML(o.pickup_location)}<br>
            Entrega: ${escapeHTML(o.destination)}<br>
            Descrição: ${escapeHTML(o.description)}
          </p>
          <label>Estado do pedido</label>
          <select class="status-select" data-id="${escapeHTML(o.id)}">
            ${statuses.map(([value, label]) =>
              `<option value="${value}" ${o.status === value ? "selected" : ""}>${label}</option>`
            ).join("")}
          </select>
        </article>
      `).join("")
      : '<div class="empty">Ainda não existem pedidos.</div>';

    document.querySelectorAll(".status-select").forEach(select => {
      select.addEventListener("change", async () => {
        const id = select.dataset.id;
        const status = select.value;
        select.disabled = true;

        try {
          const { error } = await db
            .from("vcs_orders")
            .update({ status })
            .eq("id", id);

          if (error) throw error;

          const item = orders.find(o => o.id === id);
          if (item) item.status = status;
          renderOrders();

        } catch (err) {
          console.error(err);
          notice($("adminNotice"), "Não foi possível actualizar o estado.", true);
          select.disabled = false;
        }
      });
    });
  }

  // Exportar CSV
  $("exportBtn").addEventListener("click", () => {
    const rows = [
      ["Código", "Data", "Cliente", "Telefone", "Recolha", "Destino", "Descrição", "Estado"],
      ...orders.map(o => [
        o.order_number, o.created_at, o.customer_name,
        o.customer_phone, o.pickup_location, o.destination,
        o.description, o.status
      ])
    ];

    const csv = rows.map(row =>
      row.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(";")
    ).join("\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "vcs-pedidos.csv";
    link.click();
    URL.revokeObjectURL(url);
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js")
        .catch(err => console.warn("Service Worker:", err));
    });
  }
})();