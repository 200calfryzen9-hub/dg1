import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, 
  ChevronRight, 
  BarChart3, 
  ClipboardList, 
  LayoutDashboard, 
  TrendingUp, 
  Trash2, 
  Lightbulb, 
  ArrowLeft, 
  Download, 
  Database, 
  Search, 
  Scale, 
  History, 
  ArrowRight,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area 
} from 'recharts';
import { Cattle, WeightRecord, View, DGResult } from './types';
import { getGrowthAnalysis } from './services/geminiService';

// --- 計算ロジック ---
const calculateDGBetween = (prev: { date: string, weight: number } | null, curr: { date: string, weight: number }): { dg: number, days: number, gain: number } | null => {
  if (!prev || !prev.date || !curr.date) return null;
  const d1 = new Date(prev.date);
  const d2 = new Date(curr.date);
  // 時間をリセットして日数のみを計算
  d1.setHours(0, 0, 0, 0);
  d2.setHours(0, 0, 0, 0);
  
  const diffTime = d2.getTime() - d1.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 0) return null;

  const gain = curr.weight - prev.weight;
  const dg = gain / diffDays;
  return { dg, days: diffDays, gain };
};

const calculateCurrentDG = (records: WeightRecord[]): DGResult | null => {
  if (records.length < 2) return null;
  const sorted = [...records].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const current = sorted[sorted.length - 1];
  const previous = sorted[sorted.length - 2];
  
  const result = calculateDGBetween(previous, current);
  if (!result) return null;

  return {
    currentDG: result.dg,
    periodDays: result.days,
    weightGain: result.gain,
    status: result.dg < 0.8 ? 'low' : result.dg > 1.2 ? 'high' : 'normal'
  };
};

const App: React.FC = () => {
  const [view, setView] = useState<View>('dashboard');
  const [cattles, setCattles] = useState<Cattle[]>(() => {
    const saved = localStorage.getItem('cattles');
    return saved ? JSON.parse(saved) : [];
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCattleId, setSelectedCattleId] = useState<string | null>(null);
  const [isAddingCattle, setIsAddingCattle] = useState(false);
  const [isAddingWeight, setIsAddingWeight] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [entryWeight, setEntryWeight] = useState<number | string>('');

  // クイックDG計算用
  const [qPrevDate, setQPrevDate] = useState('');
  const [qPrevWeight, setQPrevWeight] = useState('');
  const [qCurrDate, setQCurrDate] = useState(new Date().toISOString().split('T')[0]);
  const [qCurrWeight, setQCurrWeight] = useState('');
  const [qResult, setQResult] = useState<{dg: number, days: number, gain: number} | null>(null);
  const [qError, setQError] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('cattles', JSON.stringify(cattles));
  }, [cattles]);

  const filteredCattles = useMemo(() => {
    if (!searchQuery) return cattles;
    const query = searchQuery.trim();
    return cattles.filter(c => 
      c.tagId.includes(query) || 
      c.name.includes(query)
    );
  }, [cattles, searchQuery]);

  const selectedCattle = cattles.find(c => c.id === selectedCattleId);
  const lastRecord = selectedCattle?.records.length ? selectedCattle.records[selectedCattle.records.length - 1] : null;

  const stats = useMemo(() => {
    const total = cattles.length;
    const recordsWithDG = cattles.filter(c => c.records.length >= 2);
    const avgDG = recordsWithDG.length > 0 
      ? recordsWithDG.reduce((acc, c) => acc + (calculateCurrentDG(c.records)?.currentDG || 0), 0) / recordsWithDG.length 
      : 0;
    return { total, avgDG };
  }, [cattles]);

  const handleQuickCalc = () => {
    setQError(null);
    const pW = parseFloat(qPrevWeight);
    const cW = parseFloat(qCurrWeight);

    if (!qPrevDate || !qCurrDate || isNaN(pW) || isNaN(cW)) {
      setQError("すべての項目を正しく入力してください");
      setQResult(null);
      return;
    }

    const res = calculateDGBetween({ date: qPrevDate, weight: pW }, { date: qCurrDate, weight: cW });
    if (!res) {
      setQError("日付が不正です（今回が前回より後の日付か確認してください）");
      setQResult(null);
    } else {
      setQResult(res);
    }
  };

  const handleAddCattle = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const newCattle: Cattle = {
      id: crypto.randomUUID(),
      name: formData.get('name') as string,
      tagId: formData.get('tagId') as string,
      breed: formData.get('breed') as string,
      birthDate: formData.get('birthDate') as string,
      sex: formData.get('sex') as any,
      targetDG: parseFloat(formData.get('targetDG') as string) || 0.9,
      records: []
    };
    setCattles([...cattles, newCattle]);
    setIsAddingCattle(false);
  };

  const handleAddWeight = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedCattleId) return;
    const date = (e.currentTarget.elements.namedItem('date') as HTMLInputElement).value;
    const weight = parseFloat(entryWeight.toString());
    
    if (isNaN(weight)) return;

    const newRecord: WeightRecord = { id: crypto.randomUUID(), date, weight };
    setCattles(prev => prev.map(c => 
      c.id === selectedCattleId 
        ? { ...c, records: [...c.records, newRecord].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime()) } 
        : c
    ));
    setIsAddingWeight(false);
    setAiAnalysis('');
  };

  const handleRunAiAnalysis = async () => {
    if (!selectedCattle) return;
    const dg = calculateCurrentDG(selectedCattle.records);
    if (!dg) return;
    setIsAnalyzing(true);
    const analysis = await getGrowthAnalysis(selectedCattle, dg);
    setAiAnalysis(analysis);
    setIsAnalyzing(false);
  };

  const deleteCattle = (id: string) => {
    if (confirm('この個体のデータを完全に削除しますか？')) {
      setCattles(cattles.filter(c => c.id !== id));
      setSelectedCattleId(null);
      setView('cattle-list');
    }
  };

  return (
    <div className="min-h-screen pb-24 bg-slate-50">
      <header className="bg-white border-b sticky top-0 z-40 px-4 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2">
          <div className="bg-emerald-600 p-2 rounded-xl text-white shadow-lg shadow-emerald-100">
            <TrendingUp className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-800">CowDG Master</h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
        {view === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">管理頭数</span>
                <p className="text-3xl font-black text-slate-800">{stats.total}<span className="text-xs font-normal ml-1">頭</span></p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">平均DG</span>
                <p className="text-3xl font-black text-emerald-600">{stats.avgDG.toFixed(2)}<span className="text-xs font-normal ml-1 text-slate-400">kg/d</span></p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <div className="flex items-center gap-2 mb-6">
                <Scale className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-bold text-slate-800">クイックDG計算</h3>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase">前回測定日</label>
                    <input type="date" value={qPrevDate} onChange={(e)=>setQPrevDate(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase">前回体重(kg)</label>
                    <input type="number" step="0.1" value={qPrevWeight} onChange={(e)=>setQPrevWeight(e.target.value)} placeholder="0.0" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-emerald-600 uppercase">今回測定日</label>
                    <input type="date" value={qCurrDate} onChange={(e)=>setQCurrDate(e.target.value)} className="w-full p-3 bg-emerald-50 border border-emerald-100 rounded-xl outline-none text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-emerald-600 uppercase">今回体重(kg)</label>
                    <input type="number" step="0.1" value={qCurrWeight} onChange={(e)=>setQCurrWeight(e.target.value)} placeholder="0.0" className="w-full p-3 bg-emerald-50 border border-emerald-100 rounded-xl outline-none text-sm font-bold text-emerald-700" />
                  </div>
                </div>
                <button onClick={handleQuickCalc} className="w-full bg-slate-800 text-white py-4 rounded-2xl font-black text-lg active:scale-95 transition-all shadow-xl shadow-slate-200">計算を実行</button>
                {qError && <div className="p-4 bg-rose-50 text-rose-600 rounded-xl border border-rose-100 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {qError}</div>}
                {qResult && (
                  <div className="p-6 bg-emerald-600 text-white rounded-2xl shadow-xl animate-in zoom-in duration-300">
                    <div className="flex items-center gap-2 mb-4 border-b border-white/20 pb-2"><CheckCircle2 className="w-5 h-5" /><span className="font-bold">計算結果</span></div>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div><span className="block text-[10px] opacity-70 font-black">期間</span><span className="text-xl font-black">{qResult.days}日</span></div>
                      <div className="border-x border-white/20"><span className="block text-[10px] opacity-70 font-black">増体</span><span className="text-xl font-black">{qResult.gain.toFixed(1)}kg</span></div>
                      <div><span className="block text-[10px] opacity-70 font-black">DG</span><span className="text-2xl font-black">{qResult.dg.toFixed(2)}</span><span className="text-[10px] block opacity-70">kg/d</span></div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'cattle-list' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="text" placeholder="名前や識別番号で検索" value={searchQuery} onChange={(e)=>setSearchQuery(e.target.value)} className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm" />
              </div>
              <button onClick={()=>setIsAddingCattle(true)} className="bg-emerald-600 text-white p-3 rounded-2xl shadow-lg active:scale-90 transition-all"><Plus className="w-6 h-6" /></button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCattles.map(c => {
                const dg = calculateCurrentDG(c.records);
                return (
                  <div key={c.id} onClick={()=>{setSelectedCattleId(c.id); setView('cattle-detail');}} className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex justify-between items-center cursor-pointer active:bg-slate-50 transition-colors">
                    <div>
                      <h3 className="font-bold text-lg text-slate-800">{c.name}</h3>
                      <p className="text-xs text-slate-400 font-mono">ID: {c.tagId.slice(-5)}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-black text-slate-400 block">最新DG</span>
                      <span className={`text-xl font-black ${dg ? 'text-emerald-600' : 'text-slate-200'}`}>{dg ? dg.currentDG.toFixed(2) : '--'}</span>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-300 ml-2" />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === 'cattle-detail' && selectedCattle && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button onClick={()=>setView('cattle-list')} className="flex items-center gap-1 text-slate-500 font-bold"><ArrowLeft className="w-5 h-5" /> 戻る</button>
              <button onClick={()=>deleteCattle(selectedCattle.id)} className="text-rose-400 p-2"><Trash2 className="w-5 h-5" /></button>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-3xl font-black text-slate-800">{selectedCattle.name}</h2>
                  <p className="text-sm font-mono text-slate-400">個体識別番号: {selectedCattle.tagId}</p>
                </div>
                <div className="bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                  <span className="text-[10px] font-black text-emerald-600 uppercase">目標 {selectedCattle.targetDG}</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-50 p-4 rounded-2xl text-center">
                  <span className="text-[10px] font-bold text-slate-400 block mb-1">直近DG</span>
                  <p className="text-xl font-black text-emerald-600">{calculateCurrentDG(selectedCattle.records)?.currentDG.toFixed(2) || '--'}</p>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl text-center">
                  <span className="text-[10px] font-bold text-slate-400 block mb-1">最新体重</span>
                  <p className="text-xl font-black text-slate-800">{lastRecord?.weight || '--'}</p>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl text-center">
                  <span className="text-[10px] font-bold text-slate-400 block mb-1">記録数</span>
                  <p className="text-xl font-black text-slate-800">{selectedCattle.records.length}</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-slate-800 flex items-center gap-2"><History className="w-5 h-5 text-emerald-600" /> 測定履歴</h3>
                <button onClick={()=>{setEntryWeight(lastRecord?.weight || ''); setIsAddingWeight(true);}} className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-emerald-100">+ 記録追加</button>
              </div>
              <div className="space-y-3">
                {[...selectedCattle.records].reverse().map((r, i, arr) => {
                  const prev = arr[i+1];
                  const dg = prev ? calculateDGBetween(prev, r) : null;
                  return (
                    <div key={r.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block">{r.date}</span>
                        <span className="text-lg font-black text-slate-800">{r.weight} <span className="text-xs font-normal text-slate-400">kg</span></span>
                      </div>
                      {dg && (
                        <div className="text-right">
                          <span className="text-[10px] font-black text-emerald-600 uppercase block">DG</span>
                          <span className="text-sm font-black text-emerald-600">+{dg.dg.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-bold text-emerald-800">AI発育診断</h3>
                </div>
                <button onClick={handleRunAiAnalysis} disabled={isAnalyzing || selectedCattle.records.length < 2} className="text-xs font-black text-white bg-emerald-600 px-4 py-2 rounded-xl shadow-lg active:scale-95 disabled:opacity-30">
                  {isAnalyzing ? '分析中...' : '診断実行'}
                </button>
              </div>
              <div className="text-sm text-emerald-900 leading-relaxed font-medium">
                {aiAnalysis || (selectedCattle.records.length < 2 ? "分析には2回以上の測定データが必要です。" : "ボタンを押してAIの診断結果を表示します。")}
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-sm bg-slate-900/95 backdrop-blur-md p-2 rounded-full z-50 flex items-center justify-around px-4 shadow-2xl border border-white/10">
        <button onClick={()=>setView('dashboard')} className={`p-4 rounded-full transition-all active:scale-90 ${view === 'dashboard' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/50' : 'text-slate-500'}`}>
          <LayoutDashboard className="w-6 h-6" />
        </button>
        <button onClick={()=>setView('cattle-list')} className={`p-4 rounded-full transition-all active:scale-90 ${view === 'cattle-list' || view === 'cattle-detail' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/50' : 'text-slate-500'}`}>
          <ClipboardList className="w-6 h-6" />
        </button>
        <button onClick={()=>setIsAddingCattle(true)} className="p-4 rounded-full text-slate-500 active:scale-90 transition-all">
          <Plus className="w-7 h-7" />
        </button>
      </nav>

      {/* モーダル */}
      {isAddingCattle && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in duration-200">
            <div className="p-6 bg-emerald-600 text-white flex justify-between items-center"><h3 className="font-bold text-lg">個体を登録</h3><button onClick={()=>setIsAddingCattle(false)}><Plus className="w-7 h-7 rotate-45" /></button></div>
            <form onSubmit={handleAddCattle} className="p-6 space-y-4">
              <input required name="name" placeholder="名前 (例: はなこ)" className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none" />
              <input required name="tagId" placeholder="個体識別番号 (10桁)" className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none font-mono" />
              <div className="grid grid-cols-2 gap-3">
                <select name="sex" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none font-bold"><option>オス</option><option>メス</option><option>去勢</option></select>
                <input name="targetDG" type="number" step="0.1" defaultValue="0.9" placeholder="目標DG" className="p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none font-bold" />
              </div>
              <button type="submit" className="w-full bg-emerald-600 text-white py-5 rounded-2xl font-black text-lg shadow-xl shadow-emerald-100">登録を完了する</button>
            </form>
          </div>
        </div>
      )}

      {isAddingWeight && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in duration-200">
            <div className="p-6 bg-slate-900 text-white flex justify-between items-center"><h3 className="font-bold">体重を記録</h3><button onClick={()=>setIsAddingWeight(false)}><Plus className="w-7 h-7 rotate-45" /></button></div>
            <form onSubmit={handleAddWeight} className="p-6 space-y-6">
              <input required name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none font-bold" />
              <div>
                <label className="text-[10px] font-black text-slate-400 block mb-2 uppercase tracking-widest text-center">測定体重 (kg)</label>
                <input required type="number" step="0.1" value={entryWeight} onChange={(e)=>setEntryWeight(e.target.value)} className="w-full p-5 bg-emerald-50 border-2 border-emerald-200 rounded-3xl text-5xl font-black text-emerald-700 text-center outline-none" autoFocus />
                <div className="grid grid-cols-4 gap-2 mt-4">
                  {[-1.0, -0.1, +0.1, +1.0].map(diff => (
                    <button key={diff} type="button" onClick={()=>setEntryWeight(p => Math.max(0, parseFloat((parseFloat(p.toString())||0 + diff).toFixed(1))))} className="py-4 text-xs font-black rounded-2xl border-2 bg-slate-50 active:scale-90">{diff > 0 ? `+${diff}` : diff}</button>
                  ))}
                </div>
              </div>
              <button type="submit" className="w-full bg-emerald-600 text-white py-5 rounded-2xl font-black text-lg active:scale-95 shadow-xl shadow-emerald-100">保存して完了</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;