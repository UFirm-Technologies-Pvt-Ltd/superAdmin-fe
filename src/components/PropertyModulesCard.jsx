import React, { useCallback, useEffect, useState } from 'react';
import { LayoutGrid, Smartphone, Save, Lock } from 'lucide-react';
import { api } from '../api/client';
import { normalizePropertyModules, propertyModulesPayload } from './licensing';

// 2026-12-14 (owner): replaces the company-admin pages "Modules" and "Mobile App Modules" of the dashboard.
// Per property of the client: which dashboard modules are on, and which modules the mobile app shows.
// A module the client is not licensed for stays off whatever is ticked (shown locked). Changes apply within a minute.
const card = { background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '18px', marginBottom: '16px' };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px', marginBottom: '12px' };
const heading = { display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#0F172A', margin: '10px 0 6px' };

export default function PropertyModulesCard({ clientId, properties, showToast }) {
  const [propertyId, setPropertyId] = useState(0);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);

  // A new client: start with its first property.
  useEffect(() => {
    setState(null);
    setPropertyId(properties?.length ? properties[0].propertyId : 0);
  }, [clientId, properties]);

  const load = useCallback(async (cid, pid) => {
    if (!cid || !pid) return;
    setBusy(true);
    try {
      setState(normalizePropertyModules(await api.getPropertyModules(cid, pid)));
    } catch (err) {
      setState(null);
      showToast(err.message || 'Could not load the modules of this property', 'error');
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  useEffect(() => { load(clientId, propertyId); }, [clientId, propertyId, load]);

  const flip = (list, key) => setState((s) => ({ ...s, [list]: s[list].map((m) => (m.key === key ? { ...m, enabled: !m.enabled } : m)) }));

  const save = async () => {
    setBusy(true);
    try {
      setState(normalizePropertyModules(await api.savePropertyModules(clientId, propertyId, propertyModulesPayload(state))));
      showToast('Saved. The dashboard, API and mobile app follow within a minute.', 'success');
    } catch (e) {
      showToast(e.message || 'Could not save', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!properties?.length) return null;
  const canSave = state && (state.switchesReady || state.mobileReady) && !busy;

  return (
    <div style={card}>
      <div style={{ ...heading, marginTop: 0 }}><LayoutGrid size={18} /> Modules per property</div>
      <label style={{ display: 'block', fontSize: '0.85rem', color: '#475569', marginBottom: '4px' }} htmlFor="pm-property">Property</label>
      <select id="pm-property" value={propertyId} disabled={busy} onChange={(e) => setPropertyId(Number(e.target.value))}
        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', minWidth: '280px', marginBottom: '8px' }}>
        {properties.map((p) => <option key={p.propertyId} value={p.propertyId}>{p.name}</option>)}
      </select>

      {state && (
        <>
          <div style={heading}><LayoutGrid size={16} /> Dashboard and API</div>
          {!state.switchesReady && <div style={{ color: '#B45309', fontSize: '0.85rem' }}>Run docs/superadmin/03-tenant-module-tables.sql on this client's database first.</div>}
          {state.switchesReady && (
            <div style={grid}>
              {state.modules.map((m) => (
                <label key={m.key} style={{ fontSize: '0.9rem', color: m.licensed ? '#0F172A' : '#94A3B8' }}
                  title={m.alwaysOn ? 'Always on' : !m.licensed ? 'Not licensed for this client (Paid Subscriptions)' : ''}>
                  <input type="checkbox" checked={m.enabled && m.licensed} disabled={busy || m.alwaysOn || !m.licensed}
                    onChange={() => flip('modules', m.key)} />{' '}
                  {m.name}{m.alwaysOn ? ' (always on)' : ''}{!m.licensed && <> <Lock size={11} /> not licensed</>}
                </label>
              ))}
            </div>
          )}

          <div style={heading}><Smartphone size={16} /> Mobile app</div>
          {!state.mobileReady && <div style={{ color: '#B45309', fontSize: '0.85rem' }}>Run docs/mobile/03-app-modules.sql on this client's database first.</div>}
          {state.mobileReady && (
            <div style={grid}>
              {state.mobile.map((m) => (
                <label key={m.key} style={{ fontSize: '0.9rem', color: '#0F172A' }}>
                  <input type="checkbox" checked={m.enabled} disabled={busy} onChange={() => flip('mobile', m.key)} /> {m.name}
                </label>
              ))}
            </div>
          )}

          <button type="button" disabled={!canSave} onClick={save}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 16px', borderRadius: '8px', fontWeight: 600,
              border: 'none', background: '#336B93', color: '#FFFFFF', cursor: canSave ? 'pointer' : 'not-allowed', opacity: canSave ? 1 : 0.6 }}>
            <Save size={16} /> Save modules of this property
          </button>
        </>
      )}
    </div>
  );
}
