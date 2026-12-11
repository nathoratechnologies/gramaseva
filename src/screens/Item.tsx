import { Link, useParams } from 'react-router-dom';
import { useApp, useLoad } from '../lib/app';
import { CallWhatsApp, Empty, LoadError, Loading, Screen } from '../components/ui';
import { BlockButton } from '../components/Block';
import { StatStars } from '../components/near';
import { ITEM_LABEL, Photos, Specs, priceText } from './Market';
import { isBig, isTool } from '../types';
import { BookButton } from './Rent';
import { bookable } from '../lib/rental';
import { OrderButton } from './Orders';
import { PageReviews } from './Reviews';

/** One item for sale / rent: details, order and reviews. */
export function ItemPage() {
  const { id = '' } = useParams();
  const { api, profile, L, lang, pair } = useApp();
  const [l, reload, err] = useLoad(() => api.getListing(id), [id]);
  const [stat, reloadStat] = useLoad(() => api.getRatingStats('item', [id]).then((s) => s[id] ?? null).catch(() => null), [id]);
  if (err) return <Screen title=""><LoadError retry={reload} /></Screen>;
  if (l === undefined) return <Screen title=""><Loading kind="detail" /></Screen>;
  if (l === null) return <Screen title=""><Empty text={L('ഈ സാധനം ഇപ്പോൾ ഇല്ല. വിറ്റുപോയതോ വിൽക്കുന്നയാൾ മാറ്റിയതോ ആകാം.', 'This item is no longer available. It may be sold or taken down by the seller.')}><Link to="/market" className="btn">{L('മറ്റു സാധനങ്ങൾ കാണുക', 'See other items')}</Link></Empty></Screen>;
  const own = l.sellerUid === profile?.uid;
  const label = ITEM_LABEL[l.category];
  return (
    <Screen title={l.title}>
      {l.photo
        ? <img src={l.photo} alt={l.title} style={{ width: '100%', maxHeight: 300, objectFit: 'cover', borderRadius: 16 }} />
        : <span aria-hidden style={{ display: 'grid', placeItems: 'center', height: 140, fontSize: 72, borderRadius: 16, background: '#f4f6f2' }}>{label[2]}</span>}
      <Photos l={l} />
      <div className="stack" style={{ gap: 4 }}>
        <b className="h2">{priceText(l, L)}</b>
        <Specs l={l} lang={lang} />
        <StatStars s={stat ?? undefined} />
        <span className="muted">{pair([label[0], label[1]])} · {l.shopName || l.sellerName}</span>
        {l.note && <span>{l.note}</span>}
      </div>
      {!own && <CallWhatsApp phone={l.phone} text={L(`നമസ്കാരം, ഗ്രാമസേവയിൽ "${l.title}" കണ്ടു.`, `Hello, I saw "${l.title}" on Gramaseva.`)} />}
      <BookButton l={l} />
      {l.kind !== 'buy' && l.inStock !== false && !isBig(l.category) && !bookable(l) && <OrderButton to={l.sellerUid} kind="listing" listingId={l.id} {...(l.kind === 'rent' ? { label: L('വാടകയ്ക്ക് ചോദിക്കുക', 'Ask to rent') } : {})} />}
      {isTool(l.category) && l.kind === 'rent' && <p className="muted small">{L('എടുക്കുമ്പോൾ പ്രവർത്തിപ്പിച്ച് നോക്കുക. ഡെപ്പോസിറ്റ്, തിരിച്ചു കൊടുക്കേണ്ട സമയം, ഇന്ധനം ആര് എന്നിവ മുൻകൂട്ടി ഉറപ്പിക്കുക.', 'Test it when you pick it up. Agree on the deposit, return time and who pays for fuel first.')}</p>}
      {isBig(l.category) && <p className="muted small">{L('ആധാരം, RC, ബിൽ എന്നിവ നേരിട്ട് കണ്ട് ഉറപ്പാക്കിയ ശേഷം മാത്രം പണം കൊടുക്കുക. മുൻകൂർ പണം അയയ്ക്കരുത്.', 'Pay only after seeing the deed, RC or bill in person. Never send money in advance.')}</p>}
      <BlockButton big uid={l.sellerUid} name={l.shopName || l.sellerName} />
      <PageReviews kind="item" id={l.id} name={l.title} own={own} onDone={reloadStat} />
    </Screen>
  );
}
