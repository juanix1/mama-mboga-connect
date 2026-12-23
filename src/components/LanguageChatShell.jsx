import { useEffect, useMemo, useState } from 'react';
import { api, getToken } from '../lib/api';
import { localizeDocument } from './i18n';

const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'sw', label: 'Kiswahili', native: 'Kiswahili' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
];
const COPY = {
  en: { language: 'Language', chat: 'Messages', openChat: 'Open messages', chooseOrder: 'Choose an order', noOrders: 'No orders available for chat yet.', send: 'Send', placeholder: 'Write a message…', original: 'Original', translated: 'Translation', translationOff: 'Translation service is not configured yet.', voice: 'Speak message', close: 'Close', loading: 'Loading…' },
  sw: { language: 'Lugha', chat: 'Ujumbe', openChat: 'Fungua ujumbe', chooseOrder: 'Chagua oda', noOrders: 'Hakuna oda za mazungumzo bado.', send: 'Tuma', placeholder: 'Andika ujumbe…', original: 'Ujumbe wa awali', translated: 'Tafsiri', translationOff: 'Huduma ya tafsiri bado haijawekwa.', voice: 'Tamka ujumbe', close: 'Funga', loading: 'Inapakia…' },
  ar: { language: 'اللغة', chat: 'الرسائل', openChat: 'افتح الرسائل', chooseOrder: 'اختر الطلب', noOrders: 'لا توجد طلبات متاحة للمحادثة بعد.', send: 'إرسال', placeholder: 'اكتب رسالة…', original: 'النص الأصلي', translated: 'الترجمة', translationOff: 'لم يتم إعداد خدمة الترجمة بعد.', voice: 'تحدث برسالة', close: 'إغلاق', loading: 'جارٍ التحميل…' },
};
const KEY = 'mbc_language';
const SELECTED_KEY = 'mbc_language_selected';
const USER_KEY = 'mbc_language_user_id';
const readLanguage = () => {
  try { return localStorage.getItem(SELECTED_KEY) === '1' ? (localStorage.getItem(KEY) || 'en') : 'en'; } catch { return 'en'; }
};

export default function LanguageChatShell({ children }) {
  const [language, setLanguage] = useState(readLanguage);
  const [languageChangedByUser, setLanguageChangedByUser] = useState(false);
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [orderId, setOrderId] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const copy = COPY[language] || COPY.en;
  const rtl = language === 'ar';

  useEffect(() => {
    const syncAccountLanguage = async () => {
      if (!getToken()) return;
      try {
        const result = await api('/auth/me');
        const accountId = result.user?.id;
        const selectedForUser = localStorage.getItem(SELECTED_KEY) === '1';
        const previousAccountId = localStorage.getItem(USER_KEY);
        const choiceCanBeApplied = selectedForUser && (!previousAccountId || previousAccountId === accountId);
        if (choiceCanBeApplied) {
          await api('/auth/language', { method: 'PATCH', body: { language: readLanguage() } });
        } else {
          setLanguage(result.user?.language || 'en');
          localStorage.removeItem(SELECTED_KEY);
        }
        if (accountId) localStorage.setItem(USER_KEY, accountId);
      } catch { /* Keep the local preference if the profile request is temporarily unavailable. */ }
    };
    syncAccountLanguage();
    window.addEventListener('mbc-auth-changed', syncAccountLanguage);
    return () => window.removeEventListener('mbc-auth-changed', syncAccountLanguage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    try { localStorage.setItem(KEY, language); } catch { /* storage may be disabled */ }
    if (languageChangedByUser && getToken()) api('/auth/language', { method: 'PATCH', body: { language } }).catch(() => {});
  }, [language, rtl, languageChangedByUser]);

  useEffect(() => {
    const root = document.body;
    const apply = () => localizeDocument(root, language);
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [language]);

  const loadOrders = async () => {
    if (!getToken()) { setError('Sign in to use order chat.'); return; }
    setBusy(true); setError('');
    try {
      const attempts = await Promise.allSettled([api('/orders/mine'), api('/seller/orders'), api('/rider/orders'), api('/admin/orders')]);
      const rows = attempts.flatMap(result => result.status === 'fulfilled' ? (result.value.orders || []) : []);
      const unique = [...new Map(rows.map(order => [String(order._id || order.id), order])).values()];
      setOrders(unique);
      if (!orderId && unique.length) setOrderId(String(unique[0]._id || unique[0].id));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const loadMessages = async () => {
    if (!orderId) return;
    try { const result = await api('/chat/orders/' + orderId + '/messages'); setMessages(result.messages || []); }
    catch (e) { setError(e.message); }
  };

  useEffect(() => { if (open) loadOrders(); }, [open]);
  useEffect(() => {
    if (!open || !orderId) return undefined;
    loadMessages();
    const timer = window.setInterval(loadMessages, 5000);
    return () => window.clearInterval(timer);
  }, [open, orderId, language]);

  const send = async event => {
    event.preventDefault();
    if (!draft.trim() || !orderId || busy) return;
    setBusy(true); setError('');
    try {
      await api('/chat/orders/' + orderId + '/messages', { method: 'POST', body: { text: draft.trim() } });
      setDraft('');
      await loadMessages();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const dictate = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Voice dictation is not supported in this browser.'); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = language === 'ar' ? 'ar' : language === 'sw' ? 'sw-KE' : 'en-US';
    recognition.interimResults = false;
    recognition.onresult = event => setDraft(current => (current ? current + ' ' : '') + event.results[0][0].transcript);
    recognition.onerror = () => setError('Could not capture speech. Check microphone permission and try again.');
    recognition.start();
  };

  const selectedOrder = useMemo(() => orders.find(order => String(order._id || order.id) === orderId), [orders, orderId]);

  return <>
    {children}
    <div className="language-chat-controls" dir={rtl ? 'rtl' : 'ltr'}>
      <label className="language-picker"><span>{copy.language}</span><select aria-label={copy.language} value={language} onChange={event => { try { localStorage.setItem(SELECTED_KEY, '1'); if (!getToken()) localStorage.removeItem(USER_KEY); } catch { /* ignore */ } setLanguage(event.target.value); setLanguageChangedByUser(true); }}>{LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.native}</option>)}</select></label>
      <button className="chat-launcher" onClick={() => setOpen(value => !value)}>{copy.chat}</button>
    </div>
    {open && <section className="chat-panel" dir={rtl ? 'rtl' : 'ltr'} aria-label={copy.chat}>
      <header><b>{copy.chat}</b><button onClick={() => setOpen(false)} aria-label={copy.close}>×</button></header>
      <label className="chat-order-label">{copy.chooseOrder}
        <select value={orderId} onChange={event => setOrderId(event.target.value)}>
          {orders.map(order => <option key={order._id || order.id} value={order._id || order.id}>{order.orderCode || String(order._id || order.id).slice(-7)} · {order.shop?.name || 'Order'}</option>)}
        </select>
      </label>
      {busy && !orders.length ? <p>{copy.loading}</p> : null}
      {!orders.length && !busy ? <p>{copy.noOrders}</p> : null}
      {selectedOrder && <div className="chat-context"><small>{selectedOrder.orderCode || 'Order'} · {selectedOrder.status?.replaceAll('_', ' ')}</small></div>}
      <div className="chat-messages" data-no-translate>
        {messages.map(message => <article className="chat-message" key={message._id}>
          <small>{message.sender?.fullName || 'Participant'} · {new Date(message.createdAt).toLocaleString()}</small>
          <div className="chat-original"><small>{copy.original}</small><p lang={message.sourceLanguage || 'en'} dir={message.sourceLanguage === 'ar' ? 'rtl' : 'ltr'}>{message.text}</p></div>
          {message.translatedText && message.translatedText !== message.text && <div className="chat-translation"><small>{copy.translated}</small><p lang={language} dir={rtl ? 'rtl' : 'ltr'}>{message.translatedText}</p></div>}
          {message.translationAvailable === false && <small>{copy.translationOff}</small>}
        </article>)}
      </div>
      {error && <p className="chat-error" role="status">{error}</p>}
      <form onSubmit={send} className="chat-compose">
        <textarea value={draft} onChange={event => setDraft(event.target.value)} placeholder={copy.placeholder} rows={2} maxLength={2000}/>
        <div><button type="button" onClick={dictate}>{copy.voice}</button><button type="submit" disabled={!draft.trim() || busy}>{copy.send}</button></div>
      </form>
    </section>}
  </>;
}
