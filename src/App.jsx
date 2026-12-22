import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bike, CheckCircle2, Clock3, MapPin, Minus, Plus, Search, ShieldCheck, ShoppingBasket, Sprout, Store, Wallet, X } from 'lucide-react';
import { api, getToken, setToken } from './lib/api';
import AdminDashboard from './components/AdminDashboard';
import RiderDashboard from './components/RiderDashboard';
import MapView from './components/MapView';

const hasRole = (account, role) => Boolean(account && (account.role === role || account.roles?.includes(role)));
const kes = value => `KSh ${Number(value || 0).toLocaleString('en-KE')}`;
const categories = ['All', 'Vegetables', 'Fruits'];
const emojis = { Tomatoes: '🍅', 'Sukuma Wiki': '🥬', 'Red Onions': '🧅', Potatoes: '🥔', Avocados: '🥑', Bananas: '🍌', Carrots: '🥕', 'Green Pepper': '🫑' };

const orderStages = [
  { status: 'pending', label: 'Order placed', detail: 'Your order has been sent to the shop. The seller will review it.' },
  { status: 'accepted', label: 'Accepted by seller', detail: 'The seller has accepted your order.' },
  { status: 'preparing', label: 'Being prepared', detail: 'The seller is picking and preparing your items.' },
  { status: 'ready_for_pickup', label: 'Ready for pickup', detail: 'Your order is ready for collection by the delivery person.' },
  { status: 'picked_up', label: 'Picked up', detail: 'Your delivery person has collected the order.' },
  { status: 'on_the_way', label: 'On the way', detail: 'Your order is on its way to your delivery address.' },
  { status: 'delivered', label: 'Delivered', detail: 'The delivery person has marked this order as delivered. Check your items before confirming.' },
  { status: 'awaiting_confirmation', label: 'Confirm receipt', detail: 'Please confirm that your order arrived in good condition, or report a problem.' },
  { status: 'completed', label: 'Completed', detail: 'You confirmed receipt. You can now rate the shop and delivery.' },
];

function OrderProgress({ order, onUpdated }) {
  const currentIndex = order.status === 'disputed' ? orderStages.findIndex(stage => stage.status === 'awaiting_confirmation') : orderStages.findIndex(stage => stage.status === order.status);
  const cancelled = order.status === 'cancelled';
  const current = orderStages[Math.max(0, currentIndex)];
  const next = order.status !== 'disputed' && currentIndex >= 0 && currentIndex < orderStages.length - 1 ? orderStages[currentIndex + 1] : null;
  return <div className="order-progress">
    <div className="order-progress-heading">
      <div><small>ORDER PROGRESS</small><b>{cancelled ? 'Order cancelled' : order.status === 'disputed' ? 'Issue under review' : current?.label || 'Order received'}</b></div>
      <span className={cancelled ? 'progress-pill cancelled' : 'progress-pill'}>{cancelled ? 'Cancelled' : order.status === 'disputed' ? 'Support review' : order.status === 'completed' ? 'Completed' : 'In progress'}</span>
    </div>
    <p className="progress-detail">{cancelled ? 'This order was cancelled. Contact the shop if you need help.' : order.status === 'disputed' ? 'Your report has been sent to our support team for review.' : current?.detail}</p>
    {order.deliveryMethod === 'shop_attendant' && <p className="delivery-assignment-note">Delivery: your shop attendant will bring this order.</p>}
    {order.deliveryMethod === 'rider' && order.rider && <p className="delivery-assignment-note">Assigned rider: <b>{order.rider.fullName}</b>{order.rider.phone ? ' · ' + order.rider.phone : ''}</p>}
    {order.deliveryMethod === 'rider' && order.deliveryAssignmentStatus === 'unavailable' && <p className="delivery-assignment-note">No rider is available yet. We will retry when a rider comes online.</p>}
    {!cancelled && <ol className="progress-steps">
      {orderStages.map((stage, index) => <li key={stage.status} className={index < currentIndex ? 'complete' : index === currentIndex ? 'current' : ''}>
        <span className="progress-dot">{index < currentIndex ? '✓' : index + 1}</span>
        <span className="progress-step-copy"><b>{stage.label}</b>{index === currentIndex && <small>Current stage</small>}</span>
      </li>)}
    </ol>}
    {!cancelled && next && <div className="next-step"><small>WHAT HAPPENS NEXT?</small><b>{next.label}</b><span>{next.detail}</span></div>}
    {!cancelled && !next && <div className="next-step completed"><small>NEXT STEP</small><b>{order.status === 'disputed' ? 'Support is reviewing your report' : 'Order complete'}</b><span>{order.status === 'disputed' ? 'We will review the issue you reported.' : 'Thank you for shopping with a local seller.'}</span></div>}
    {(order.status === 'delivered' || order.status === 'awaiting_confirmation') && <div className="order-next-step"><b>Did you receive everything?</b><p>Confirm only if your items arrived in good condition. If anything is missing or damaged, report it instead.</p><div className="order-actions"><button className="primary-btn" onClick={async()=>{if(!window.confirm('Confirm that you received this order in good condition?'))return;try{await api('/orders/'+(order._id||order.id)+'/confirm-receipt',{method:'PATCH',body:{}});await onUpdated?.();}catch(error){window.alert(error.message);}}}>Confirm received</button><button className="add-btn" onClick={async()=>{const reason=window.prompt('Enter issue type: missing_items, damaged_items, wrong_order, not_received or other','missing_items');if(!['missing_items','damaged_items','wrong_order','not_received','other'].includes(reason))return window.alert('Choose one of the listed issue types.');const details=window.prompt('Describe the problem (optional)','')||'';try{await api('/orders/'+(order._id||order.id)+'/dispute',{method:'POST',body:{reason,details}});await onUpdated?.();}catch(error){window.alert(error.message);}}}>Report a problem</button></div></div>}
    {order.status === 'completed' && !order.review?.submittedAt && <div className="order-next-step"><b>How was your order?</b><p>Rate the shop and delivery to help other customers.</p><button className="primary-btn" onClick={async()=>{const rating=Number(window.prompt('Rate the shop from 1 to 5 stars','5'));if(!Number.isInteger(rating)||rating<1||rating>5)return;const deliveryRating=Number(window.prompt('Rate delivery from 1 to 5 stars','5'));if(!Number.isInteger(deliveryRating)||deliveryRating<1||deliveryRating>5)return;const comment=window.prompt('Optional review','')||'';try{await api('/orders/'+(order._id||order.id)+'/review',{method:'POST',body:{rating,deliveryRating,comment}});await onUpdated?.();}catch(error){window.alert(error.message);}}}>Rate your order</button></div>}
    {order.review?.submittedAt && <p className="review-thanks">Thanks for reviewing this order · Shop {order.review.rating}/5 · Delivery {order.review.deliveryRating}/5</p>}
  </div>;
}

export default function App() {
  const [tab, setTab] = useState('market');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [products, setProducts] = useState([]);
  const [shops, setShops] = useState([]);
  const [cart, setCart] = useState({});
  const [showCart, setShowCart] = useState(false);
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('');
  const [authForm, setAuthForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sellerApplication, setSellerApplication] = useState(null);
  const [myShop, setMyShop] = useState(null);
  const [myProducts, setMyProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [sellerOrders, setSellerOrders] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [orderLocations, setOrderLocations] = useState({});
  const [deliveryPicker, setDeliveryPicker] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState('rider');
  const [deliveryAddress, setDeliveryAddress] = useState('Githurai 45');
  const [deliveryLocation, setDeliveryLocation] = useState(null);

  const announce = message => {
    setNotice(message);
    window.clearTimeout(announce.timer);
    announce.timer = window.setTimeout(() => setNotice(''), 3500);
  };

  const loadMarket = useCallback(async () => {
    setLoading(true);
    try {
      const [productResult, shopResult] = await Promise.all([api('/products'), api('/shops')]);
      setProducts(productResult.products || []);
      setShops(shopResult.shops || []);
    } catch (error) {
      announce(error.message);
      setProducts([]);
      setShops([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAccount = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setSellerApplication(null);
      setMyShop(null);
      setMyProducts([]);
      setSellerOrders([]);
      setLedger([]);
      setOrders([]);
      return;
    }

    // Authentication is the only request allowed to end the local session.
    // A missing shop or a temporary dashboard API failure must never log out a seller.
    let currentUser;
    try {
      const result = await api('/auth/me');
      currentUser = result.user;
      setUser(currentUser);
    } catch (error) {
      if (error.status === 401) {
        setToken(null);
        setUser(null);
      }
      announce(error.message);
      return;
    }

    const [sellerResult, ordersResult] = await Promise.allSettled([
      api('/seller/me'),
      api('/orders/mine'),
    ]);

    if (sellerResult.status === 'fulfilled') {
      setSellerApplication(sellerResult.value.application || null);
      const shop = sellerResult.value.shop || null;
      setMyShop(shop);
    } else {
      announce(sellerResult.reason?.message || 'Could not load your seller profile. Your session is still active.');
    }

    if (ordersResult.status === 'fulfilled') {
      setOrders(ordersResult.value.orders || []);
    } else {
      announce(ordersResult.reason?.message || 'Could not load your orders. Your session is still active.');
    }

    // Do not clear seller state when the seller-profile request itself failed.
    if (sellerResult.status !== 'fulfilled') return;
    const shop = sellerResult.value.shop || null;

    if (!hasRole(currentUser, 'seller')) {
      setMyProducts([]);
      setSellerOrders([]);
      setLedger([]);
      return;
    }

    if (!shop) {
      // A seller without a Shop document remains signed in and can create one.
      setMyProducts([]);
      setSellerOrders([]);
      setLedger([]);
      return;
    }

    const [productsResult, sellerOrdersResult, ledgerResult] = await Promise.allSettled([
      api('/products/mine'),
      api('/seller/orders'),
      api('/seller/ledger'),
    ]);
    if (productsResult.status === 'fulfilled') setMyProducts(productsResult.value.products || []);
    else announce(productsResult.reason?.message || 'Could not load your products. Your session is still active.');
    if (sellerOrdersResult.status === 'fulfilled') setSellerOrders(sellerOrdersResult.value.orders || []);
    else announce(sellerOrdersResult.reason?.message || 'Could not load seller orders. Your session is still active.');
    if (ledgerResult.status === 'fulfilled') setLedger(ledgerResult.value.entries || []);
    else announce(ledgerResult.reason?.message || 'Could not load your business records. Your session is still active.');
  }, []);

  useEffect(() => { loadMarket(); }, [loadMarket]);
  useEffect(() => { loadAccount(); }, [loadAccount]);
  useEffect(() => {
    if (tab !== 'orders' || !user) return undefined;
    const timer = window.setInterval(async () => { try { const result = await api('/orders/mine'); setOrders(result.orders || []); } catch { /* Preserve the last order list during transient network errors. */ } }, 30000);
    return () => window.clearInterval(timer);
  }, [tab, user, loadAccount]);

  const filtered = useMemo(() => products.filter(product =>
    (category === 'All' || product.category === category) &&
    (product.name.toLowerCase().includes(query.toLowerCase()) || product.shop?.name?.toLowerCase().includes(query.toLowerCase()))
  ), [products, query, category]);
  const cartItems = products.filter(product => (cart[product.id] || 0) > 0);
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const subtotal = cartItems.reduce((sum, product) => sum + product.priceKes * cart[product.id], 0);

  const addToCart = product => {
    const existing = cartItems.find(item => item.shop?.id !== product.shop?.id);
    if (existing) return announce('One order can contain products from one shop only. Clear your basket to choose another shop.');
    setCart(current => ({ ...current, [product.id]: (current[product.id] || 0) + 1 }));
  };
  const removeFromCart = id => setCart(current => ({ ...current, [id]: Math.max(0, (current[id] || 0) - 1) }));

  const submitAuth = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const path = authMode === 'signup' ? '/auth/register' : '/auth/login';
      const result = await api(path, { method: 'POST', body: authMode === 'signup' ? authForm : { email: authForm.email, password: authForm.password } });
      setToken(result.token);
      setUser(result.user);
      setAuthMode('');
      setAuthForm({ fullName: '', email: '', phone: '', password: '' });
      announce(authMode === 'signup' ? 'Your account has been created.' : 'Welcome back.');
      await loadAccount();
    } catch (error) {
      announce(error.message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    setToken(null);
    setUser(null);
    setOrders([]);
    setTab('market');
    announce('You have signed out.');
  };

  const applyToSell = async () => {
    if (!user) return setAuthMode('signin');
    const shopName = window.prompt('What is your shop name?');
    if (!shopName) return;
    const phone = window.prompt('Your contact phone number');
    if (!phone) return;
    const area = window.prompt('Your location', 'Githurai 45') || 'Githurai 45';
    try {
      await api('/seller-applications', { method: 'POST', body: { shopName, phone, area } });
      announce('Seller application submitted for review.');
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const createShop = async () => {
    const name = window.prompt('Shop name');
    if (!name) return;
    const phone = window.prompt('Shop phone number');
    if (!phone) return;
    const addressText = window.prompt('Market stall, landmark or address', 'Githurai 45') || '';
    try {
      await api('/shops', { method: 'POST', body: { name, phone, addressText, area: 'Githurai 45' } });
      announce('Shop created. It must be verified before appearing in the marketplace.');
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const toggleShopAttendantDelivery = async () => {
    try {
      await api('/shops/me', { method: 'PATCH', body: { shopAttendantDeliveryEnabled: !myShop?.shopAttendantDeliveryEnabled } });
      announce(myShop?.shopAttendantDeliveryEnabled ? 'Shop attendant delivery disabled.' : 'Shop attendant delivery enabled.');
      await loadAccount();
      await loadMarket();
    } catch (error) { announce(error.message); }
  };

  const addProduct = async () => {
    const name = window.prompt('Produce name');
    if (!name) return;
    const priceKes = Number(window.prompt('Price in KSh'));
    if (!Number.isFinite(priceKes) || priceKes <= 0) return announce('Enter a valid price.');
    const stockQuantity = Number(window.prompt('Available stock quantity', '10'));
    if (!Number.isFinite(stockQuantity) || stockQuantity < 0) return announce('Enter a valid stock quantity.');
    const unit = window.prompt('Unit (kg, bunch, piece, crate)', 'kg') || 'kg';
    const category = window.prompt('Category: Vegetables or Fruits', 'Vegetables') || 'Vegetables';
    const imageUrl = window.prompt('Product image URL (optional; leave blank to use the produce icon)', '') || '';
    try {
      await api('/products', { method: 'POST', body: { name, priceKes, stockQuantity, unit, category, imageUrl } });
      announce('Product added.');
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const updateProduct = async product => {
    const priceKes = Number(window.prompt('Price in KSh', String(product.priceKes)));
    if (!Number.isFinite(priceKes) || priceKes <= 0) return announce('Enter a valid price.');
    const stockQuantity = Number(window.prompt('Stock quantity', String(product.stockQuantity)));
    if (!Number.isFinite(stockQuantity) || stockQuantity < 0) return announce('Enter a valid stock quantity.');
    try {
      await api('/products/' + product.id, { method: 'PATCH', body: { priceKes, stockQuantity } });
      announce('Product updated.');
      await loadAccount();
      await loadMarket();
    } catch (error) { announce(error.message); }
  };

  const checkout = async () => {
    if (!user) { setShowCart(false); setAuthMode('signin'); return; }
    setDeliveryMethod('rider');
    setDeliveryPicker(true);
  };

  const placeOrder = async () => {
    if (!deliveryAddress.trim()) return announce('Enter a delivery address or landmark.');
    if (deliveryMethod === 'rider' && !deliveryLocation) return announce('Pin your delivery point so we can find the nearest available rider.');
    if (deliveryMethod === 'shop_attendant' && !cartItems[0]?.shop?.shopAttendantDeliveryEnabled) return announce('This shop has not enabled shop attendant delivery.');
    try {
      const result = await api('/orders', {
        method: 'POST',
        body: {
          items: cartItems.map(product => ({ productId: product.id, quantity: cart[product.id] })),
          deliveryAddress: deliveryAddress.trim(),
          deliveryMethod,
          ...(deliveryLocation ? { deliveryLocation } : {}),
        },
      });
      setCart({});
      setShowCart(false);
      setDeliveryPicker(false);
      announce('Order ' + result.order.orderCode + ' placed successfully.');
      await loadMarket();
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const useCurrentDeliveryLocation = () => {
    if (!navigator.geolocation) return announce('Location is not supported on this device.');
    navigator.geolocation.getCurrentPosition(position => {
      setDeliveryLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      announce('Your current location has been pinned.');
    }, error => announce(error.code === 1 ? 'Please allow location access, or tap the map to place a pin.' : error.message), { enableHighAccuracy: true, timeout: 12000 });
  };

  const refreshRiderLocation = async order => {
    try {
      const result = await api('/orders/' + (order._id || order.id) + '/location');
      setOrderLocations(current => ({ ...current, [order._id || order.id]: result.location || null }));
      if (!result.location) announce('The rider has not shared a location yet.');
    } catch (error) { announce(error.message); }
  };

  useEffect(() => {
    if (tab !== 'orders' || !orders.some(order => ['picked_up', 'on_the_way'].includes(order.status))) return undefined;
    const poll = () => orders.filter(order => ['picked_up', 'on_the_way'].includes(order.status)).forEach(async order => {
      try {
        const id = order._id || order.id;
        const result = await api('/orders/' + id + '/location');
        setOrderLocations(current => ({ ...current, [id]: result.location || null }));
      } catch { /* Keep the last known position if a brief network request fails. */ }
    });
    poll();
    const timer = window.setInterval(poll, 10000);
    return () => window.clearInterval(timer);
  }, [tab, orders]);

  const updateOrderStatus = async (order, status) => {
    try {
      await api('/seller/orders/' + (order._id || order.id) + '/status', { method: 'PATCH', body: { status } });
      announce('Order status updated.');
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const addLedgerEntry = async () => {
    const entryType = window.prompt('Record type: sale or expense', 'sale');
    if (!['sale', 'expense'].includes(entryType)) return;
    const description = window.prompt('Short description');
    if (!description) return;
    const amountKes = Number(window.prompt('Amount in KSh'));
    if (!Number.isFinite(amountKes) || amountKes <= 0) return announce('Enter a valid amount.');
    try {
      await api('/seller/ledger', { method: 'POST', body: { entryType, description, amountKes } });
      announce('Business entry saved.');
      await loadAccount();
    } catch (error) { announce(error.message); }
  };

  const sales = ledger.filter(entry => entry.entryType === 'sale').reduce((sum, entry) => sum + entry.amountKes, 0);
  const expenses = ledger.filter(entry => entry.entryType === 'expense').reduce((sum, entry) => sum + entry.amountKes, 0);

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); setTab('market'); }}>
        <span className="brand-mark"><Sprout size={22}/></span><span><b>Mama Mboga</b><small>CONNECT</small></span>
      </a>
      <nav>
        <button className={tab === 'market' ? 'active' : ''} onClick={() => setTab('market')}>Marketplace</button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>My orders</button>
        {hasRole(user, 'seller') && <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}>My business</button>}
        {hasRole(user, 'admin') && <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>Admin dashboard</button>}
        {hasRole(user, 'rider') && <button className={tab === 'rider' ? 'active' : ''} onClick={() => setTab('rider')}>Rider dashboard</button>}
      </nav>
      <div className="top-actions">
        <span className="location-pill"><MapPin size={14}/> Githurai 45</span>
        <button className="icon-btn" onClick={() => setShowCart(true)} aria-label="Cart"><ShoppingBasket/>{count > 0 && <i>{count}</i>}</button>
        {user ? <><span className="location-pill">{user.fullName}</span><button className="role-toggle" onClick={signOut}>Sign out</button></> : <><button className="role-toggle auth-btn" onClick={() => setAuthMode('signin')}>Sign in</button><button className="role-toggle auth-btn signup-btn" onClick={() => setAuthMode('signup')}>Create account</button></>}
      </div>
    </header>

    <main className="page">
      {tab === 'market' && <>
        <section className="hero">
          <div><span className="eyebrow">FRESH FROM YOUR NEIGHBOURHOOD</span><h1>Your local market,<br/><em>now at your fingertips.</em></h1>
            <p>Shop fresh vegetables and fruits from trusted mama mbogas around Githurai 45. Support local sellers and get your groceries delivered.</p>
            <button className="primary-btn" onClick={() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' })}>Shop fresh produce <ArrowRight size={17}/></button>
            <div className="stats"><b>Githurai 45</b><span>Our first neighbourhood</span></div>
          </div>
          <div className="hero-art"><div className="produce-bowl">🥑</div><span>🍅</span><span>🥕</span><span>🥬</span><span>🧅</span></div>
        </section>
        <section className="trust"><div><ShieldCheck/><b>Verified neighbourhood sellers</b></div><div><Bike/><b>Flexible delivery</b></div><div><Wallet/><b>Secure order records</b></div><div><Sprout/><b>Support local</b></div></section>
        <section id="products">
          <div className="section-head"><div><span className="eyebrow">THE NEIGHBOURHOOD MARKET</span><h2>Fresh picks for today</h2><p>Good food, fair prices, right around the corner.</p></div></div>
          <div className="tools"><label className="search"><Search/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tomatoes, sukuma, a shop..."/></label>
            <div className="pills">{categories.map(item => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
          </div>
          {loading ? <p>Loading fresh produce…</p> : <div className="product-grid">{filtered.map(product => <article className="product-card" key={product.id}>
            <div className="product-visual">{product.imageUrl ? <img src={product.imageUrl} alt={product.name} loading="lazy"/> : <span>{emojis[product.name] || '🥬'}</span>}<small>FRESH</small></div>
            <div className="product-info"><small>{product.shop?.name}</small><h3>{product.name}</h3><div className="product-bottom"><b>{kes(product.priceKes)} <small>/ {product.unit}</small></b><button className="add-btn" onClick={() => addToCart(product)}><Plus size={15}/>{cart[product.id] || 'Add'}</button></div></div>
          </article>)}</div>}
          {!loading && filtered.length === 0 && <p>No available produce yet. Approved sellers will appear here when they list stock.</p>}
        </section>
        <section className="shops"><span className="eyebrow">MEET YOUR LOCAL SELLERS</span><h2>Good people. Fresh produce.</h2><div className="shop-grid">{shops.map(shop => <article className="shop-card" key={shop.id}><div className="shop-avatar">{shop.name.split(' ').map(word => word[0]).slice(0, 2).join('').toUpperCase()}</div><div><b>{shop.name} <ShieldCheck size={14}/></b><small>{shop.area} · Verified seller</small></div></article>)}</div></section>
        <section className="seller-cta"><Store size={30}/><div><span className="eyebrow">ARE YOU A MAMA MBOGA?</span><h2>Take your small shop online.</h2><p>Manage stock, record sales and reach more customers.</p></div><button onClick={() => hasRole(user, 'seller') ? setTab('dashboard') : sellerApplication?.status === 'pending' ? announce('Your seller application is already under review.') : applyToSell()}>{sellerApplication?.status === 'pending' ? 'Application under review' : user?.role === 'seller' ? 'Open seller dashboard' : 'Apply to sell'} <ArrowRight size={16}/></button></section>
      </>}

      {tab === 'orders' && <section className="tracking"><div className="section-head"><div><span className="eyebrow">ORDER HISTORY</span><h1>Your orders</h1><p>See the latest status of your purchases.</p></div></div>
        {!user ? <div className="panel"><p>Sign in to view your orders.</p><button className="primary-btn" onClick={() => setAuthMode('signin')}>Sign in</button></div> : orders.length === 0 ? <div className="panel"><h2>No orders yet</h2><p>Your completed checkouts will appear here.</p></div> : <div className="dash-columns">{orders.map(order => <article className="order-card" key={order._id || order.id}><span className="eyebrow">{order.orderCode}</span><h3>{order.shop?.name || 'Neighbourhood shop'}</h3><p>{order.items?.map(item => item.productName + ' × ' + item.quantity).join(', ')}</p><OrderProgress order={order} onUpdated={async()=>{const result=await api('/orders/mine');setOrders(result.orders||[]);}}/><p><MapPin size={14}/> {order.deliveryAddress}</p><b>Total: {kes(order.totalKes)}</b>{['picked_up', 'on_the_way'].includes(order.status) && <><div className="rider"><span><small>Rider location</small>{orderLocations[order._id || order.id] ? <b>Updated {new Date(orderLocations[order._id || order.id].recordedAt).toLocaleTimeString('en-KE')}</b> : <small>Waiting for rider GPS…</small>}</span><button className="add-btn" onClick={() => refreshRiderLocation(order)}>Refresh location</button></div><MapView markers={[
          ...(order.deliveryLocation ? [{ latitude: order.deliveryLocation.latitude, longitude: order.deliveryLocation.longitude, label: 'Your delivery point' }] : []),
          ...(orderLocations[order._id || order.id] ? [{ latitude: orderLocations[order._id || order.id].latitude, longitude: orderLocations[order._id || order.id].longitude, label: 'Rider location' }] : []),
        ]} height={260} showLine/><small className="disclaimer">Rider location refreshes automatically while the delivery is active and the rider is sharing GPS.</small></>}</article>)}</div>}
      </section>}

      {tab === 'admin' && hasRole(user, 'admin') && <AdminDashboard />}
      {tab === 'rider' && hasRole(user, 'rider') && <RiderDashboard />}

      {tab === 'dashboard' && <section className="dashboard"><span className="eyebrow">SELLER WORKSPACE · GITHURAI 45</span><h1>{myShop?.name || 'Your seller workspace'}</h1>
        {!user ? <div className="panel"><p>Sign in to manage your shop.</p></div> : !hasRole(user, 'seller') ? <div className="panel"><h2>{sellerApplication?.status === 'pending' ? 'Application under review' : 'Become a Mama Mboga seller'}</h2><p>{sellerApplication?.status === 'pending' ? 'Your seller application is being reviewed.' : 'Apply to sell on Mama Mboga Connect. Our team will review your details.'}</p><button className="primary-btn" onClick={applyToSell} disabled={sellerApplication?.status === 'pending'}>{sellerApplication?.status === 'pending' ? 'Application under review' : 'Submit seller application'}</button></div> : !myShop ? <div className="panel"><h2>Create your shop</h2><p>Your seller account is approved. Create your shop profile to start listing produce.</p><button className="primary-btn" onClick={createShop}>Create shop profile</button></div> : <>
          <div className="panel"><h2>Shop status: {myShop.isVerified ? 'Verified' : 'Awaiting verification'}</h2><p>{myShop.isVerified ? 'Your shop can appear in the public marketplace.' : 'Your shop remains private until an administrator verifies it.'}</p><div className="shop-delivery-setting"><div><b>Shop attendant delivery</b><small>{myShop.shopAttendantDeliveryEnabled ? 'Customers can choose delivery by your own attendant.' : 'Allow customers to choose your shop attendant for delivery.'}</small></div><button className={myShop.shopAttendantDeliveryEnabled ? 'add-btn' : 'primary-btn'} onClick={toggleShopAttendantDelivery}>{myShop.shopAttendantDeliveryEnabled ? 'Disable' : 'Enable'}</button></div><button className="primary-btn" onClick={addProduct}><Plus size={16}/> Add produce</button></div>
          <div className="panel ledger-panel"><div className="drawer-head"><h2>Sales & expenses</h2><button className="add-btn" onClick={addLedgerEntry}><Plus size={14}/> Record entry</button></div><div className="ledger-summary"><span>Sales <b>{kes(sales)}</b></span><span>Expenses <b>{kes(expenses)}</b></span><span>Balance <b>{kes(sales - expenses)}</b></span></div>{ledger.map(entry => <div className="stock-row" key={entry.id}><span>{entry.description}<small>{entry.entryType}</small></span><b>{entry.entryType === 'expense' ? '-' : '+'}{kes(entry.amountKes)}</b></div>)}</div>
          <div className="dash-columns"><div className="panel"><h2>Your stock</h2>{myProducts.map(product => <div className="stock-row" key={product.id}><span>{product.name}</span><b>{kes(product.priceKes)}/{product.unit}</b><small>{product.stockQuantity} in stock</small><button className="add-btn" onClick={() => updateProduct(product)}>Edit</button></div>)}</div>
            <div className="panel"><h2>Incoming orders</h2>{sellerOrders.length === 0 ? <p>No real orders yet.</p> : sellerOrders.map(order => <div className="stock-row" key={order.id}><span><b>{order.orderCode}</b><small>{order.items?.map(item => item.productName + ' × ' + item.quantity).join(', ')}</small></span><div><b>{kes(order.totalKes)}</b><small>{order.deliveryMethod === 'shop_attendant' ? 'Shop attendant delivery' : 'Rider delivery'}{order.rider?.fullName ? ' · Rider: ' + order.rider.fullName : ''}</small><select aria-label="Update order status" value={order.status} disabled={['awaiting_confirmation', 'completed', 'disputed', 'cancelled'].includes(order.status) || (['ready_for_pickup', 'picked_up', 'on_the_way'].includes(order.status) && order.deliveryMethod !== 'shop_attendant')} onChange={event => updateOrderStatus(order, event.target.value)}>{['pending', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way', 'delivered', 'awaiting_confirmation', 'cancelled'].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></div></div>)}</div>
          </div>
        </>}
      </section>}
    </main>
    <footer><b><Sprout size={17}/> Mama Mboga Connect</b><span>Growing local businesses, one order at a time · Githurai 45 🇰🇪</span></footer>

    {showCart && <div className="overlay" onClick={() => setShowCart(false)}><aside className="cart-drawer" onClick={event => event.stopPropagation()}><div className="drawer-head"><h2>Your shopping basket</h2><button className="icon-btn" onClick={() => setShowCart(false)}><X/></button></div>
      {count === 0 ? <p>Your basket is empty. Add fresh produce to get started.</p> : <>{cartItems.map(product => <div className="cart-line" key={product.id}><span>{emojis[product.name] || '🥬'} {product.name}</span><div><button onClick={() => removeFromCart(product.id)}><Minus size={13}/></button> {cart[product.id]} <button onClick={() => addToCart(product)}><Plus size={13}/></button></div><b>{kes(product.priceKes * cart[product.id])}</b></div>)}<div className="cart-total"><span>Subtotal + delivery</span><b>{kes(subtotal + 60)}</b></div><button className="primary-btn full" onClick={checkout}>Place order <ArrowRight size={16}/></button><small className="disclaimer">Delivery fee: KSh 60. Payment collection is not enabled yet. Orders must contain items from one shop.</small></>}
    </aside></div>}

    {deliveryPicker && <div className="overlay" onClick={() => setDeliveryPicker(false)}><section className="auth-modal delivery-picker" role="dialog" aria-modal="true" aria-labelledby="delivery-title" onClick={event => event.stopPropagation()}>
      <div className="drawer-head"><div><span className="eyebrow">DELIVERY LOCATION</span><h2 id="delivery-title">Pin your drop-off point</h2></div><button className="icon-btn" onClick={() => setDeliveryPicker(false)}><X/></button></div>
      <p>Choose who will bring your order, then enter your delivery address.</p>
      <div className="delivery-options">
        <button type="button" className={deliveryMethod === 'rider' ? 'selected' : ''} onClick={() => setDeliveryMethod('rider')}><Bike size={18}/><span><b>Deliver with a rider</b><small>We find the nearest available rider automatically.</small></span></button>
        {cartItems[0]?.shop?.shopAttendantDeliveryEnabled && <button type="button" className={deliveryMethod === 'shop_attendant' ? 'selected' : ''} onClick={() => setDeliveryMethod('shop_attendant')}><Store size={18}/><span><b>Deliver with shop attendant</b><small>Your shop handles the delivery.</small></span></button>}
      </div>
      <label>Delivery address or landmark<input value={deliveryAddress} onChange={event => setDeliveryAddress(event.target.value)} placeholder="House, street, stage or landmark" /></label>
      {deliveryMethod === 'rider' && <>
        <button type="button" className="add-btn" onClick={useCurrentDeliveryLocation}><MapPin size={14}/> Use my current location</button>
        <MapView center={[-1.2078,36.9075]} markers={deliveryLocation?[{latitude:deliveryLocation.latitude,longitude:deliveryLocation.longitude,label:'Your delivery point',draggable:true}]:[]} onPick={setDeliveryLocation} height={300}/>
        <small className="disclaimer">{deliveryLocation ? `Pinned: ${deliveryLocation.latitude.toFixed(5)}, ${deliveryLocation.longitude.toFixed(5)}` : 'Pin your exact delivery point to help us select the nearest available rider.'}</small>
      </>}
      {deliveryMethod === 'shop_attendant' && <small className="disclaimer">The shop attendant will contact you to coordinate delivery. Share a clear landmark above.</small>}
      <button className="primary-btn full" onClick={placeOrder}>{deliveryMethod === 'rider' ? 'Find a rider & place order' : 'Place order with shop attendant'} <ArrowRight size={16}/></button>
    </section></div>}
    {authMode && <div className="overlay auth-overlay" onClick={() => !busy && setAuthMode('')}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={event => event.stopPropagation()}>
      <div className="drawer-head"><div><span className="eyebrow">MAMA MBOGA CONNECT</span><h2 id="auth-title">{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2></div><button className="icon-btn" onClick={() => setAuthMode('')}><X/></button></div>
      <form onSubmit={submitAuth}>{authMode === 'signup' && <label>Full name<input required minLength="2" value={authForm.fullName} onChange={event => setAuthForm({ ...authForm, fullName: event.target.value })}/></label>}
        <label>Email address<input type="email" required value={authForm.email} onChange={event => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com"/></label>
        {authMode === 'signup' && <label>Phone number (optional)<input type="tel" value={authForm.phone} onChange={event => setAuthForm({ ...authForm, phone: event.target.value })} placeholder="07xx xxx xxx"/></label>}
        <label>Password<input type="password" required minLength="8" value={authForm.password} onChange={event => setAuthForm({ ...authForm, password: event.target.value })} placeholder="At least 8 characters"/></label>
        <button className="primary-btn full" type="submit" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'}</button>
      </form><p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to Mama Mboga Connect?'} <button onClick={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')}>{authMode === 'signup' ? 'Sign in' : 'Create account'}</button></p>
    </section></div>}
    {notice && <div className="toast"><CheckCircle2 size={17}/>{notice}</div>}
  </div>;
}
