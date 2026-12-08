'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { api, useApi, money, type ProductPage, type Product, type Vendor, type Category } from '../components/commerce-client';
import { BrandLoader } from '../components/brand-loader';
import { ErrorState } from '../components/error-state';
const labels = { PENDING: 'Pending review', APPROVED: 'Approved', REJECTED: 'Rejected' };
export function ProductReview() {
    const [status, setStatus] = useState('PENDING');
    const [vendorId, setVendorId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<Product | null>(null);
    const [editCategoryId, setEditCategoryId] = useState('');
    const [reason, setReason] = useState('');
    const [checked, setChecked] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const params = new URLSearchParams({ page: String(page), limit: '20', search, ...(status ? { reviewStatus: status } : {}), ...(vendorId ? { vendorId } : {}), ...(categoryId ? { categoryId } : {}) });
    const list = useApi<ProductPage>('/admin/products?' + params);
    const vendors = useApi<Vendor[]>('/admin/vendors?limit=100');
    const categories = useApi<Category[]>('/catalog/categories');
    useEffect(() => {
        if (!selected) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selected]);
    function closeReview() { setSelected(null); setMessage(''); }
    async function decide(decision: 'APPROVED' | 'REJECTED') {
        if (!selected) return;
        setBusy(true); setMessage('');
        try { await api('/admin/products/' + selected.id + '/review', 'POST', { decision, reviewVersion: selected.reviewVersion, ...(decision === 'REJECTED' ? { reason: reason.trim() } : {}) }); setSelected(null); list.reload(); setMessage(decision === 'APPROVED' ? 'Product approved. Enabled products from approved stores are now published.' : 'Product rejected. The vendor can see your reason and resubmit.'); }
        catch (e) { setMessage((e as Error).message); setSelected(null); list.reload(); }
        finally { setBusy(false); }
    }
    async function toggle(p: Product) { setBusy(true); setMessage(''); try { await api('/admin/products/' + p.id, 'PATCH', { active: !p.active }); setSelected(null); list.reload(); setMessage(p.active ? 'Product unpublished.' : 'Approved product enabled.'); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }
    const currentCategoryId = selected ? selected.categoryId || selected.category?.id || '' : '';
    return <section className="panel"><div className="panel-heading"><div><h2>Product reviews</h2><p className="muted">Review the complete listing before approving it for customers.</p></div><button onClick={list.reload}>Refresh</button></div>
        <div className="filter-row"><select aria-label="Review status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All review statuses</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><select aria-label="Vendor" value={vendorId} onChange={e => { setVendorId(e.target.value); setPage(1); }}><option value="">All vendors</option>{vendors.data?.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select><select aria-label="Category" value={categoryId} onChange={e => { setCategoryId(e.target.value); setPage(1); }}><option value="">All categories</option>{categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><input aria-label="Search products" placeholder="Search product title" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
        <p role="status">{message}</p>{list.loading && <BrandLoader label="Loading products…" />}{list.error && <ErrorState variant="panel" message={list.error} onRetry={list.reload} />}{vendors.error && <ErrorState variant="inline" message={vendors.error} onRetry={vendors.reload} />}
        <div className="catalog">{list.data?.items.map(p => <article key={p.id}>{p.images[0] ? <Image src={p.images[0]} alt={p.name} width={180} height={150} unoptimized style={{ objectFit: 'contain' }} /> : <p>No images supplied</p>}<h3>{p.name}</h3><p>{p.vendor?.name} · {p.category?.name}</p><p>{money(p.priceMinor)} · {p.stock} in stock</p>{p.variants.length > 0 && <p>{p.variants.length} variant{p.variants.length === 1 ? '' : 's'}</p>}<span className="pill">{labels[p.reviewStatus]}</span><p>{p.reviewStatus === 'APPROVED' ? (p.active && p.vendor?.status === 'APPROVED' ? 'Published' : 'Unpublished') : 'Not published'}</p>{p.rejectionReason && <p>Rejection reason: {p.rejectionReason}</p>}<button className="primary" onClick={() => { setSelected(p); setEditCategoryId(p.categoryId || p.category?.id || ''); setReason(''); setChecked(false); setMessage(''); }}>{p.reviewStatus === 'PENDING' ? 'Review product' : 'View details'}</button></article>)}</div>
        {!list.loading && !list.error && list.data?.total === 0 && <p>No products match this review status.</p>}<div className="live-actions"><button disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page} · {list.data?.total || 0} products</span><button disabled={page * 20 >= (list.data?.total || 0)} onClick={() => setPage(p => p + 1)}>Next</button></div>
        {selected && <div className="review-backdrop">
            <section className="review-modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
                <header className="review-head">
                    <div className="review-head-text">
                        <h2 id="review-title">{selected.name}</h2>
                        <div className="review-badges">
                            <span className={'review-status ' + selected.reviewStatus.toLowerCase()}><i />{labels[selected.reviewStatus]}</span>
                            <span className="review-vendor"><span className="review-vendor-icon" aria-hidden="true">{selected.vendor?.name?.charAt(0) || 'B'}</span>{selected.vendor?.name}</span>
                            {selected.vendor?.status && <span className="pill">{selected.vendor.status}</span>}
                            {(selected.vendor?.city || selected.vendor?.zone) && <span className="review-dot" aria-hidden="true">·</span>}
                            {(selected.vendor?.city || selected.vendor?.zone) && <span>{selected.vendor?.city} / {selected.vendor?.zone}</span>}
                        </div>
                    </div>
                    <button type="button" className="review-close" aria-label="Close review" disabled={busy} onClick={closeReview}>×</button>
                </header>
                <div className="review-body">
                    <div className="review-column">
                        <section className="review-card">
                            <h3>All Product Images ({selected.images.length})<small>Primary thumbnail</small></h3>
                            {selected.images.length ? <div className="review-images">{selected.images.map((src, i) => <a key={src + i} href={src} target="_blank" rel="noopener noreferrer" className={i === 0 ? 'primary-thumb' : undefined}><Image src={src} alt={`${selected.name}, image ${i + 1}`} width={220} height={220} unoptimized /></a>)}</div> : <p className="review-empty">No images supplied.</p>}
                        </section>
                        <section className="review-card">
                            <h3>Description</h3>
                            <p className="review-text">{selected.description || 'No description supplied.'}</p>
                        </section>
                        <section className="review-card">
                            <h3>Variants ({selected.variants.length})</h3>
                            {selected.variants.length ? <div className="table-scroll"><table><thead><tr><th style={{ width: 45 }}>Photo</th><th>Variant</th><th>Price</th><th>Stock</th></tr></thead><tbody>{selected.variants.map(v => <tr key={v.id}><td>{v.image ? <Image src={v.image} alt="" width={36} height={36} unoptimized style={{ objectFit: 'cover', borderRadius: 4 }} /> : '—'}</td><td>{v.name}</td><td>{money(v.priceMinor)}</td><td>{v.stock}</td></tr>)}</tbody></table></div> : <p className="review-text muted">No variants. The base price and stock apply.</p>}
                        </section>
                        <section className="review-card">
                            <h3>Attributes / Specifications</h3>
                            {Object.keys(selected.attributes).length ? <dl className="review-attrs">{Object.entries(selected.attributes).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl> : <p className="review-text muted">No attributes supplied.</p>}
                        </section>
                    </div>
                    <aside className="review-column review-side">
                        <section className="review-card">
                            <h3>Category &amp; Listing Details</h3>
                            <label className="review-field">Category
                                <select aria-label="Change product category" value={editCategoryId} onChange={e => setEditCategoryId(e.target.value)} disabled={busy}>
                                    {currentCategoryId && !categories.data?.some(c => c.id === currentCategoryId) && <option value={currentCategoryId}>{selected.category?.name || 'Current category'}</option>}
                                    {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </label>
                            {editCategoryId && editCategoryId !== currentCategoryId && <button type="button" className="review-save" disabled={busy} onClick={async () => { setBusy(true); setMessage(''); try { await api('/admin/products/' + selected.id, 'PATCH', { categoryId: editCategoryId }); const updatedCat = categories.data?.find(c => c.id === editCategoryId); setSelected({ ...selected, categoryId: editCategoryId, category: updatedCat ? { ...updatedCat } : selected.category }); list.reload(); setMessage('Product category updated.'); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }}>Save category</button>}
                            <dl className="review-meta">
                                <div><dt>Price</dt><dd>{money(selected.priceMinor)}</dd></div>
                                <div><dt>Stock</dt><dd>{selected.stock} unit{selected.stock === 1 ? '' : 's'}</dd></div>
                                <div><dt>Vendor Publication</dt><dd><span className={'review-toggle ' + (selected.active ? 'on' : 'off')}>{selected.active ? 'Enabled' : 'Disabled'}</span></dd></div>
                            </dl>
                            <div className="review-field review-slug-field">Slug<div className="review-slug">{selected.slug}</div></div>
                        </section>
                        <section className="review-card">
                            <h3>Moderation &amp; Approval</h3>
                            {selected.reviewStatus === 'PENDING' ? <>
                                <label className="review-check"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} disabled={busy} /><span>I have reviewed the title, every image, description, category, price, variants and specifications.</span></label>
                                <button type="button" className="review-approve" disabled={busy || !checked} onClick={() => void decide('APPROVED')}>Approve Product</button>
                                <p className="review-or"><span>OR REJECT</span></p>
                                <label className="review-field">Reason for Rejection
                                    <textarea minLength={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} placeholder="Explain what the vendor needs to correct." />
                                </label>
                                <button type="button" className="review-reject" disabled={busy || reason.trim().length < 3} onClick={() => void decide('REJECTED')}>Reject with Reason</button>
                            </> : selected.reviewStatus === 'APPROVED' ? <>
                                <p className="review-text muted">This product is approved. Control whether it is visible to customers.</p>
                                <button type="button" className="review-approve" disabled={busy} onClick={() => void toggle(selected)}>{selected.active ? 'Unpublish Product' : 'Enable Publication'}</button>
                            </> : <>
                                <p className="review-text muted">Waiting for the vendor to correct and resubmit this product.</p>
                                {selected.rejectionReason && <p className="review-reason"><b>Rejection reason</b>{selected.rejectionReason}</p>}
                            </>}
                            {message && <p className="review-message" role="status">{message}</p>}
                        </section>
                    </aside>
                </div>
                <footer className="review-foot">
                    <p>Press <kbd>Esc</kbd> to close · All moderation actions are logged</p>
                    <div>
                        <button type="button" className="review-cancel" disabled={busy} onClick={closeReview}>Cancel</button>
                        <button type="button" className="review-delete" disabled={busy} onClick={async () => { if (!confirm(`Are you sure you want to permanently delete "${selected.name}"? This cannot be undone.`)) return; setBusy(true); setMessage(''); try { await api('/admin/products/' + selected.id, 'DELETE'); setSelected(null); list.reload(); setMessage('Product deleted.'); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }}>Delete Product</button>
                    </div>
                </footer>
            </section></div>}
    </section>;
}
