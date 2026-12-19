import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Check, RefreshCw, ShieldCheck, Store, Users, Package, Bike, ClipboardList } from 'lucide-react';

const money = value => `KSh ${Number(value || 0).toLocaleString('en-KE')}`;
const date = value => value ? new Date(value).toLocaleDateString('en-KE') : '—';

export default function AdminDashboard() {
  const [metrics, setMetrics] = useState({});
  const [applications, setApplications] = useState([]);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [riders, setRiders] = useState([]);
  const [users, setUsers] = useState([]);
  const [section, setSection] = useState('overview');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [overview, applicationData, shopData, orderData, userData, productData] = await Promise.all([
        api('/admin/overview'), api('/admin/seller-applications'), api('/admin/shops'),
        api('/admin/orders'), api('/admin/users'), api('/admin/products'),
      ]);
      setMetrics(overview.metrics || {});
      setApplications(applicationData.applications || []);
      setShops(shopData.shops || []);
      setProducts(productData.products || []);
      setOrders(orderData.orders || []);
      setUsers(userData.users || []);
      setRiders((userData.users || []).filter(user => user.role === 'rider'));
      setMessage('');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const review = async (application, decision) => {
    const reviewNote = decision === 'rejected' ? (window.prompt('Reason for rejection (optional)') || '') : '';
    try {
      await api(`/admin/seller-applications/${application._id || application.id}`, { method: 'PATCH', body: { decision, reviewNote } });
      setMessage(`Application ${decision}.`);
      await refresh();
    } catch (error) { setMessage(error.message); }
  };

  const verifyShop = async shop => {
    try {
      await api(`/admin/shops/${shop._id || shop.id}/verification`, { method: 'PATCH', body: { isVerified: !shop.isVerified } });
      setMessage(shop.isVerified ? 'Shop verification removed.' : 'Shop verified.');
      await refresh();
    } catch (error) { setMessage(error.message); }
  };

  const assignRider = async order => {
    if (!riders.length) return setMessage('Create rider accounts before assigning deliveries.');
    const riderId = window.prompt(`Enter rider ID for order ${order.orderCode}:\n${riders.map(r => `${r.fullName} — ${r.phone || r.email} — ${(r._id || r.id)}`).join('\n')}`);
    if (!riderId) return;
    try {
      await api(`/admin/orders/${order._id || order.id}/assign-rider`, { method: 'PATCH', body: { riderId: riderId.trim() } });
      setMessage('Rider assigned.');
      await refresh();
    } catch (error) { setMessage(error.message); }
  };

  const cards = [
    ['Customers', metrics.customers, Users], ['Sellers', metrics.sellers, Store],
    ['Riders', metrics.riders, Bike], ['Pending applications', metrics.pendingApplications, ClipboardList],
    ['Shops to verify', metrics.unverifiedShops, ShieldCheck], ['Products', metrics.products, Package],
    ['All orders', metrics.orders, ClipboardList], ['Active orders', metrics.openOrders, RefreshCw],
  ];

  return <section className="dashboard admin-dashboard">
    <div className="admin-heading"><div><span className="eyebrow">CONTROL CENTRE</span><h1>Admin dashboard</h1><p>Manage the Githurai 45 marketplace, sellers and deliveries.</p></div><button className="add-btn" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
    {message && <div className="admin-message" role="status">{message}</div>}
    <div className="admin-tabs">{[['overview','Overview'],['applications','Seller applications'],['shops','Shops'],['orders','Orders'],['products','Products'],['users','Users & riders']].map(([key,label]) => <button key={key} className={section===key?'selected':''} onClick={()=>setSection(key)}>{label}</button>)}</div>
    {section === 'overview' && <>
      <div className="metrics admin-metrics">{cards.map(([label,value,Icon])=><article className="metric" key={label}><span><Icon size={18}/></span><small>{label}</small><b>{Number(value||0).toLocaleString('en-KE')}</b></article>)}</div>
      <div className="dash-columns"><div className="panel"><h2>Seller applications waiting</h2>{applications.length ? applications.slice(0,5).map(app=><div className="stock-row" key={app._id || app.id}><span>{app.shopName}<small>{app.user?.fullName} · {app.area}</small></span><b>Pending</b></div>):<p>No pending applications.</p>}</div><div className="panel"><h2>Latest orders</h2>{orders.slice(0,5).map(order=><div className="stock-row" key={order._id || order.id}><span>{order.orderCode}<small>{order.customer?.fullName || 'Customer'} · {order.shop?.name || 'Shop'}</small></span><b>{order.status?.replaceAll('_',' ')}</b></div>)}</div></div>
    </>}
    {section === 'applications' && <div className="panel"><h2>Seller applications</h2>{applications.length===0?<p>There are no pending applications.</p>:applications.map(app=><article className="admin-record" key={app._id || app.id}><div><b>{app.shopName}</b><p>{app.user?.fullName} · {app.user?.email} · {app.phone} · {app.area}</p><small>Submitted {date(app.createdAt)}</small></div><div className="admin-actions"><button className="primary-btn" onClick={()=>review(app,'approved')}><Check size={14}/> Approve</button><button className="danger-btn" onClick={()=>review(app,'rejected')}>Reject</button></div></article>)}</div>}
    {section === 'shops' && <div className="panel"><h2>Shop verification</h2>{shops.length===0?<p>No shops registered yet.</p>:shops.map(shop=><article className="admin-record" key={shop._id || shop.id}><div><b>{shop.name}</b><p>{shop.owner?.fullName} · {shop.owner?.email} · {shop.area}</p><small>{shop.addressText || 'No address provided'} · {shop.isOpen?'Open':'Closed'}</small></div><button className={shop.isVerified?'danger-btn':'primary-btn'} onClick={()=>verifyShop(shop)}>{shop.isVerified?'Unverify shop':'Verify shop'}</button></article>)}</div>}
    {section === 'orders' && <div className="panel"><h2>Order oversight</h2>{orders.length===0?<p>No orders have been placed yet.</p>:orders.map(order=><article className="admin-record" key={order._id || order.id}><div><b>{order.orderCode} · {money(order.totalKes)}</b><p>{order.customer?.fullName || 'Customer'} → {order.shop?.name || 'Shop'}</p><small>{order.status?.replaceAll('_',' ')} · {order.deliveryAddress}</small><small>Rider: {order.rider?.fullName || 'Not assigned'}</small></div><div className="admin-actions">{['ready_for_pickup','picked_up','on_the_way'].includes(order.status) && <button className="add-btn" onClick={()=>assignRider(order)}>Assign rider</button>}<select aria-label={`Set status for ${order.orderCode}`} value={order.status} onChange={async e=>{try{await api(`/admin/orders/${order._id || order.id}/status`,{method:'PATCH',body:{status:e.target.value}});await refresh();}catch(error){setMessage(error.message);}}}>{['pending','accepted','preparing','ready_for_pickup','picked_up','on_the_way','delivered','cancelled'].map(status=><option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select></div></article>)}</div>}
    {section === 'products' && <div className="panel"><h2>Product moderation</h2>{products.length===0?<p>No products have been listed yet.</p>:products.map(product=><article className="admin-record" key={product.id || product._id}><div><b>{product.name}</b><p>{product.shop?.name || 'Shop'} · {money(product.priceKes)} / {product.unit} · Stock: {product.stockQuantity}</p><small>{product.category}</small></div><button className={product.isAvailable?'danger-btn':'primary-btn'} onClick={async()=>{try{await api(`/admin/products/${product.id || product._id}/availability`,{method:'PATCH',body:{isAvailable:!product.isAvailable}});setMessage('Product listing updated.');await refresh();}catch(error){setMessage(error.message);}}}>{product.isAvailable?'Hide listing':'Publish listing'}</button></article>)}</div>}
    {section === 'users' && <div className="panel"><h2>Users and rider access</h2><p>New accounts start as customers. Assign rider access only to trusted delivery staff.</p>{users.map(user=><article className="admin-record" key={user._id || user.id}><div><b>{user.fullName}</b><p>{user.email} · {user.phone || 'No phone'}</p><small>Joined {date(user.createdAt)} · Current role: {user.role}</small></div><div className="admin-actions"><select aria-label={`Role for ${user.fullName}`} value={user.role} disabled={user.role==='admin' || user.role==='seller'} onChange={async e=>{try{await api(`/admin/users/${user._id || user.id}/role`,{method:'PATCH',body:{role:e.target.value}});setMessage('User role updated.');await refresh();}catch(error){setMessage(error.message);}}}><option value="customer">Customer</option><option value="rider">Rider</option><option value="seller">Seller (approval only)</option><option value="admin">Admin (protected)</option></select></div></article>)}</div>}
  </section>;
}
