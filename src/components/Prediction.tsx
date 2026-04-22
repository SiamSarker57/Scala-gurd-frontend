import React, { useEffect, useState } from 'react';
import { API as DEFAULT_API } from '../api';

const apiCandidates = [
  DEFAULT_API,
  '/api',
  `http://${location.hostname}:5000`,
  'http://localhost:5000',
  `http://${location.hostname}:5000`,
  'http://127.0.0.1:5000',
];

async function fetchWithFallback(path:string, options?:RequestInit) {
  const errors: string[] = [];
  for (const base of apiCandidates) {
    const url = `${base}${path}`;
    try {
      const r = await fetch(url, options);
      if (!r.ok) {
        const j = await r.json().catch(()=>null);
        const err = j && j.error ? j.error : `HTTP ${r.status}`;
        errors.push(`${url} -> ${err}`);
        continue;
      }
      return r;
    } catch (e:any) {
      errors.push(`${url} -> ${e.message || e}`);
      // try next
    }
  }
  throw new Error('All endpoints failed:\n' + errors.join('\n'));
}

const Prediction: React.FC = () => {
  const [features, setFeatures] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string,string>>({});
  const [csvRow, setCsvRow] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeMethod, setActiveMethod] = useState<'manual'|'csv'|'file'|null>(null);

  useEffect(() => {
    let mounted = true;
    setLoadingFeatures(true);
    fetchWithFallback('/api/features')
      .then((r) => r.json())
      .then((j) => { if (mounted) setFeatures(j.features || []) })
      .catch((e:any) => { if (mounted) setError('Failed to load features: '+String(e)); })
      .finally(()=>{ if (mounted) setLoadingFeatures(false) });
    return ()=>{ mounted = false; };
  }, []);

  // set active method helpers
  const markManual = () => { setActiveMethod('manual'); setFile(null); setCsvRow(''); };
  const markCSV = () => { setActiveMethod('csv'); setFile(null); setValues({}); };
  const markFile = () => { setActiveMethod('file'); setCsvRow(''); setValues({}); };

  const handleChange = (k:string, v:string) => {
    if (activeMethod !== 'manual') markManual();
    setValues((s) => ({...s, [k]: v}));
  };

  const handleCSVChange = (txt:string) => {
    if (txt && txt.trim() !== '') markCSV();
    else if (activeMethod === 'csv') setActiveMethod(null);
    setCsvRow(txt);
  };

  const handleFileChange = (f:File | null) => {
    setFile(f);
    if (f) markFile();
    else if (activeMethod === 'file') setActiveMethod(null);
  };

  const handleSubmit = async (e:React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      let resp:any;
      if (activeMethod === 'file' && file) {
        const fd = new FormData();
        fd.append('file', file);
        resp = await fetchWithFallback('/api/predict', { method: 'POST', body: fd });
      } else if (activeMethod === 'csv' && csvRow && csvRow.trim() !== '') {
        resp = await fetchWithFallback('/api/predict', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({csv_row: csvRow}) });
      } else if (activeMethod === 'manual') {
        if (features.length === 0) throw new Error('Feature list not loaded');
        const vals:string[] = features.map((f) => (values[f] || '').toString());
        if (vals.some((v) => v === '')) throw new Error('Please fill all feature fields');
        resp = await fetchWithFallback('/api/predict', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({values: vals}) });
      } else {
        throw new Error('Select one input method: manual, CSV row, or file');
      }
      const json = await resp.json();
      setResult(json.results || null);
    } catch (err:any) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  // styles
  const containerStyle: React.CSSProperties = { maxWidth:1000, margin:'20px auto', padding:20, fontFamily: 'Inter, Roboto, Arial, sans-serif' };
  const gridStyle: React.CSSProperties = { display:'grid', gridTemplateColumns:'1fr 1fr', gap:30, alignItems:'start' };
  const cardStyle: React.CSSProperties = { background:'#fff', borderRadius:8, padding:20, boxShadow:'0 6px 18px rgba(3,7,18,0.06)' };
  const headerStyle: React.CSSProperties = { textAlign:'center', marginBottom:20 };
  const labelStyle: React.CSSProperties = { display:'block', marginBottom:6, fontSize:14, color:'#333' };
  const inputStyle: React.CSSProperties = { width:'100%', padding:'8px 10px', borderRadius:6, border:'1px solid #ddd' };
  const btnStyle: React.CSSProperties = { padding:'10px 16px', background:'#2563EB', color:'#fff', border:'none', borderRadius:6, cursor:'pointer' };
  const badgeStyle: React.CSSProperties = { display:'inline-block', padding:'4px 8px', borderRadius:999, fontSize:12, background:'#eef2ff', color:'#3730a3', marginLeft:8 };

  return (
    <div style={containerStyle}>
      <h1 style={headerStyle}>Prediction</h1>
      <div style={{textAlign:'center', marginBottom:12}}>
        <small>Choose exactly one input method — selecting one disables the others.</small>
        {activeMethod && <span style={badgeStyle}>{activeMethod.toUpperCase()} ACTIVE</span>}
      </div>

      <div style={gridStyle}>
        <div style={cardStyle}>
          <h3>Manual Inputs</h3>
          {loadingFeatures && <p>Loading feature list...</p>}
          {error && <p style={{color:'red'}}>{error}</p>}

          <form onSubmit={handleSubmit}>
            {features.map((f) => (
              <div key={f} style={{marginBottom:12}}>
                <label style={labelStyle}>{f}</label>
                <input style={inputStyle} type="number" step="any" value={values[f]||''} onChange={(e)=>handleChange(f,e.target.value)} disabled={activeMethod === 'file' || activeMethod === 'csv'} />
              </div>
            ))}

            <div style={{marginTop:10}}>
              <label style={labelStyle}>Or paste CSV row (comma-separated)</label>
              <textarea style={{...inputStyle, height:80}} value={csvRow} onChange={(e)=>handleCSVChange(e.target.value)} disabled={activeMethod === 'manual' || activeMethod === 'file'} />
            </div>

            <div style={{marginTop:10}}>
              <label style={labelStyle}>Or upload CSV file</label>
              <input type="file" accept=".csv" onChange={(e)=>handleFileChange(e.target.files ? e.target.files[0] : null)} disabled={activeMethod === 'manual' || activeMethod === 'csv'} />
            </div>

            <div style={{marginTop:16}}>
              <button style={btnStyle} type="submit" disabled={submitting}>{submitting ? 'Predicting...' : 'Upload & Predict'}</button>
            </div>
          </form>
        </div>

        <div style={cardStyle}>
          <h3>Prediction Result</h3>
          {!result && <p style={{color:'#666'}}>No result yet. Fill inputs or upload CSV and click Upload & Predict.</p>}

          {result && result.length > 0 && (
            <div>
              {result.map((r:any) => (
                <div key={r.index} style={{padding:12, borderRadius:6, marginBottom:10, background: r.prediction === 'MALICIOUS' ? '#fff5f5' : '#f0fdf4', border: r.prediction === 'MALICIOUS' ? '1px solid #fecaca' : '1px solid #bbf7d0' }}>
                  <div style={{fontWeight:700}}>Sample {r.index}</div>
                  <div>Prediction: <span style={{color: r.prediction === 'MALICIOUS' ? '#b91c1c' : '#065f46', fontWeight:600}}>{r.prediction}</span></div>
                  <div>Confidence: {r.confidence !== null ? `${r.confidence}%` : 'N/A'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Prediction;
