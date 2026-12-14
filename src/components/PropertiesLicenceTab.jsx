import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, ShieldAlert, RefreshCw, Save, CheckCircle2, Lock } from 'lucide-react';
import { api } from '../api/client';
import { licensingError, normalizeLicensing, ownedByOther } from './licensing';
import PropertyModulesCard from './PropertyModulesCard';

// Tab 4 (2026-12-12): which properties of a company database belong to a client, and whether its licence is enforced.
// Modules and dates are set in "Paid Subscriptions"; this tab decides WHERE they apply and WHETHER they apply.
//  - One property belongs to at most one client of a database (the API refuses overlaps, 409).
//  - "All properties no other client has": one such client per database.
//  - Enforce OFF: the client's users keep every module (as today). ON: modules not licensed disappear from the
//    dashboard menu, the API and the mobile app within a minute (licences are copied to the company database on save).
const card = { background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '18px', marginBottom: '16px' };
const btn = (primary, disabled) => ({
  display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 16px', borderRadius: '8px', fontWeight: 600,
  border: primary ? 'none' : '1px solid #CBD5E1', background: primary ? '#336B93' : '#FFFFFF',
  color: primary ? '#FFFFFF' : '#334155', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
});

export default function PropertiesLicenceTab({ showToast }) {
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState(null);
  const [lic, setLic] = useState(null);
  const [allRemaining, setAllRemaining] = useState(true);
  const [chosen, setChosen] = useState([]);
  const [enforce, setEnforce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingClients, setLoadingClients] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.getPaidSubscriptions({ pageSize: 100 });
        const items = res?.items || res?.Items || (Array.isArray(res) ? res : []);
        if (!alive) return;
        setClients(items);
        if (items.length) setClientId(Number(items[0].propertyId ?? items[0].PropertyId));
      } catch (err) {
        showToast(err.message || 'Failed to load clients', 'error');
      } finally {
        if (alive) setLoadingClients(false);
      }
    })();
    return () => { alive = false; };
  }, [showToast]);

  const loadClient = useCallback(async (id) => {
    if (!id) return;
    setBusy(true);
    try {
      const data = normalizeLicensing(await api.getLicensing(id));
      setLic(data);
      setEnforce(data.enforce);
      setAllRemaining(data.allRemaining);
      setChosen(data.allRemaining ? [] : data.properties.filter((p) => p.assigned).map((p) => p.propertyId));
    } catch (err) {
      setLic(null);
      showToast(err.message || 'Failed to load properties', 'error');
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  useEffect(() => { loadClient(clientId); }, [clientId, loadClient]);

  const client = useMemo(() => clients.find((c) => Number(c.propertyId ?? c.PropertyId) === clientId), [clients, clientId]);
  const paid = client?.paidModules || client?.PaidModules || [];
  const notLicensed = client?.inactiveModules || client?.InactiveModules || [];

  // The client's own properties (as saved): the module switches below are set per property.
  const clientProperties = useMemo(() => (lic?.properties || []).filter((p) => (lic.allRemaining ? !ownedByOther(p, clientId) : p.assigned)), [lic, clientId]);

  const toggle = (id) => setChosen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async () => {
    const err = licensingError({ allRemaining, chosen });
    if (err) { showToast(err, 'error'); return; }
    if (enforce && !lic?.enforce) {
      const names = notLicensed.map((m) => m.moduleName || m.ModuleName).filter(Boolean);
      const extra = names.length ? `\n\nThese modules are NOT licensed and will disappear for this client's users:\n• ${names.join('\n• ')}` : '';
      if (!window.confirm(`Enforce the licence for Client ${clientId}?${extra}`)) return;
    }
    setBusy(true);
    try {
      const data = normalizeLicensing(await api.saveLicensing(clientId, { enforce, propertyIds: allRemaining ? [] : chosen }));
      setLic(data);
      showToast('Saved. Licences copied to the company database.', 'success');
    } catch (e) {
      showToast(e.message || 'Could not save', 'error');
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setBusy(true);
    try {
      const r = await api.syncLicences();
      showToast(`Licences copied to ${r?.Databases ?? r?.databases ?? 0} database(s).`, 'success');
    } catch (e) {
      showToast(e.message || 'Copy failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: '16px', alignItems: 'start' }}>
      <div style={card}>
        <div style={{ fontWeight: 700, marginBottom: '10px', color: '#0F172A' }}>Clients</div>
        {loadingClients && <div style={{ color: '#64748B' }}>Loading…</div>}
        {!loadingClients && !clients.length && <div style={{ color: '#64748B' }}>No clients.</div>}
        {clients.map((c) => {
          const id = Number(c.propertyId ?? c.PropertyId);
          const active = id === clientId;
          return (
            <button key={id} type="button" disabled={busy} onClick={() => setClientId(id)}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', marginBottom: '6px', borderRadius: '8px',
                border: active ? '2px solid #336B93' : '1px solid #E2E8F0', background: active ? '#F0F7FB' : '#FFFFFF', cursor: 'pointer' }}>
              <div style={{ fontWeight: 700, color: '#0F172A' }}>{c.clientName ?? c.ClientName}</div>
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>#{id}{(c.isClientActive ?? c.IsClientActive) === false ? ' · inactive' : ''}</div>
            </button>
          );
        })}
      </div>

      <div>
        {lic && !lic.ready && (
          <div style={{ ...card, background: '#FFFBEB', borderColor: '#FCD34D' }}>{lic.message || 'Run docs/superadmin/02-client-properties.sql on master_auth first.'}</div>
        )}

        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#0F172A', marginBottom: '8px' }}>
            <CheckCircle2 size={18} /> Licensed modules (edit in Paid Subscriptions)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {paid.map((m) => (
              <span key={m.moduleId ?? m.ModuleId} style={{ padding: '4px 10px', borderRadius: '999px', background: '#ECFDF5', color: '#065F46', fontSize: '0.8rem' }}>
                {m.moduleName ?? m.ModuleName}{(m.validTill ?? m.ValidTill) ? ` · till ${String(m.validTill ?? m.ValidTill).slice(0, 10)}` : ''}
              </span>
            ))}
            {notLicensed.map((m) => (
              <span key={`x${m.moduleId ?? m.ModuleId}`} style={{ padding: '4px 10px', borderRadius: '999px', background: '#FEF2F2', color: '#991B1B', fontSize: '0.8rem' }}>
                <Lock size={11} /> {m.moduleName ?? m.ModuleName}
              </span>
            ))}
            {!paid.length && !notLicensed.length && <span style={{ color: '#64748B' }}>No modules mapped.</span>}
          </div>
        </div>

        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
            <Building2 size={18} /> Properties of {lic?.databaseName || 'the company database'}
          </div>
          {lic?.message && lic.ready && <div style={{ color: '#B45309', fontSize: '0.85rem', marginBottom: '8px' }}>{lic.message}</div>}
          <label style={{ display: 'block', marginBottom: '6px' }}>
            <input type="radio" checked={allRemaining} disabled={busy || !lic?.ready} onChange={() => setAllRemaining(true)} /> All properties no other client has
          </label>
          <label style={{ display: 'block', marginBottom: '10px' }}>
            <input type="radio" checked={!allRemaining} disabled={busy || !lic?.ready} onChange={() => setAllRemaining(false)} /> Only these properties
          </label>
          {!allRemaining && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px', marginBottom: '10px' }}>
              {(lic?.properties || []).map((p) => {
                const other = ownedByOther(p, clientId);
                return (
                  <label key={p.propertyId} style={{ fontSize: '0.9rem', color: other ? '#94A3B8' : '#0F172A' }}>
                    <input type="checkbox" disabled={busy || other} checked={chosen.includes(p.propertyId)} onChange={() => toggle(p.propertyId)} />{' '}
                    {p.name}{other ? ` (${p.ownerClientName || `Client ${p.ownerClientId}`})` : ''}
                  </label>
                );
              })}
            </div>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', borderRadius: '8px', background: enforce ? '#FEF2F2' : '#F8FAFC', marginBottom: '12px' }}>
            <input type="checkbox" checked={enforce} disabled={busy || !lic?.ready} onChange={() => setEnforce(!enforce)} />
            <ShieldAlert size={16} color={enforce ? '#B91C1C' : '#64748B'} />
            <span><b>Enforce licence</b> — off: this client keeps every module (as today). On: only licensed modules, until their dates.</span>
          </label>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" style={btn(true, busy || !lic?.ready)} disabled={busy || !lic?.ready} onClick={save}><Save size={16} /> Save</button>
            <button type="button" style={btn(false, busy)} disabled={busy} onClick={syncNow}><RefreshCw size={16} /> Copy licences now</button>
          </div>
        </div>

        {lic?.ready && <PropertyModulesCard clientId={clientId} properties={clientProperties} showToast={showToast} />}
      </div>
    </div>
  );
}
