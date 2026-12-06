// VCS Delivery — protótipo local. Altere o PIN antes de qualquer teste público.
const ADMIN_PIN = "2468";
const KEY = "vcs_delivery_orders_v1";
const $ = id => document.getElementById(id);
const getOrders = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const saveOrders = orders => localStorage.setItem(KEY, JSON.stringify(orders));
const modal = $("adminModal");
$("adminOpen").onclick = () => { modal.classList.remove("hidden"); $("loginView").classList.remove("hidden"); $("dashboard").classList.add("hidden"); $("pin").value=""; };
$("closeAdmin").onclick = () => modal.classList.add("hidden");
modal.addEventListener("click", e => { if(e.target === modal) modal.classList.add("hidden"); });
$("orderForm").addEventListener("submit", e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const order = { id: "VCS-" + Date.now().toString().slice(-7), ...data, status:"Pendente", createdAt:new Date().toISOString() };
  const orders = getOrders(); orders.unshift(order); saveOrders(orders);
  $("customerNotice").textContent = `Pedido ${order.id} registado neste dispositivo. A equipa VCS deverá confirmar os detalhes.`;
  $("customerNotice").classList.add("show"); e.target.reset();
});
$("loginBtn").onclick = () => {
  if($("pin").value === ADMIN_PIN) { $("loginView").classList.add("hidden"); $("dashboard").classList.remove("hidden"); renderOrders(); }
  else $("loginError").textContent = "Código incorrecto. Tente novamente.";
};
$("pin").addEventListener("keydown", e => { if(e.key === "Enter") $("loginBtn").click(); });
$("logoutBtn").onclick = () => { $("dashboard").classList.add("hidden"); $("loginView").classList.remove("hidden"); };
$("filterStatus").onchange = renderOrders;
function renderOrders(){
  const all = getOrders(), filter = $("filterStatus").value;
  $("totalCount").textContent = all.length;
  $("pendingCount").textContent = all.filter(o=>o.status==="Pendente").length;
  $("doneCount").textContent = all.filter(o=>o.status==="Concluído").length;
  const shown = filter==="Todos" ? all : all.filter(o=>o.status===filter);
  $("ordersList").innerHTML = shown.length ? shown.map(o=>`
    <article class="order">
      <div class="order-top"><div><strong>${esc(o.id)} · ${esc(o.customer)}</strong><small>${new Date(o.createdAt).toLocaleString("pt-PT")}</small></div></div>
      <p><b>${esc(o.service)}</b><br>Telefone: ${esc(o.phone)}<br>Recolha: ${esc(o.pickup)}<br>Entrega: ${esc(o.destination)}${o.details ? "<br>Detalhes: "+esc(o.details):""}</p>
      <label>Estado do pedido</label><select data-id="${esc(o.id)}" class="status-select"><option ${o.status==="Pendente"?"selected":""}>Pendente</option><option ${o.status==="Em andamento"?"selected":""}>Em andamento</option><option ${o.status==="Concluído"?"selected":""}>Concluído</option><option ${o.status==="Cancelado"?"selected":""}>Cancelado</option></select>
    </article>`).join("") : '<div class="empty">Ainda não existem pedidos nesta instalação.</div>';
  document.querySelectorAll(".status-select").forEach(s=>s.onchange=()=>{const a=getOrders();const o=a.find(x=>x.id===s.dataset.id);if(o){o.status=s.value;saveOrders(a);renderOrders();}});
}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("exportBtn").onclick = () => {
  const rows = [["Código","Data","Cliente","Telefone","Serviço","Recolha","Destino","Detalhes","Estado"], ...getOrders().map(o=>[o.id,o.createdAt,o.customer,o.phone,o.service,o.pickup,o.destination,o.details,o.status])];
  const csv = rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\n");
  const blob = new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}), url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url;a.download="vcs-pedidos.csv";a.click();URL.revokeObjectURL(url);
};
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));