"use client";

import { useEffect,useState } from "react";
import { getSupabase } from "@/lib/supabase";

type Campaign = {
  id:string;
  name:string;
  advertiser_name:string;
  status:string;
  placement:string;
  impressions:number;
  clicks:number;
  ctr:number;
  pricing_model:"cpm"|"cpc"|null;
  rate:number|null;
  currency:string;
  estimated_revenue:number;
};

export default function AdRevenueInsights() {
  const [days,setDays] = useState(30);
  const [rows,setRows] = useState<Campaign[]>([]);
  const [rates,setRates] = useState<Record<string,string>>({});
  const [models,setModels] = useState<Record<string,"cpm"|"cpc">>({});
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState("");
  const [message,setMessage] = useState("");

  const supabase = getSupabase();

  async function loadData() {
    if (!supabase) {
      setMessage("Supabase connection unavailable");
      setLoading(false);
      return;
    }

    setLoading(true);

    const {data,error} = await supabase.rpc(
      "nb_admin_ad_revenue",{p_days:days}
    );

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    const payload = data as {campaigns?:Campaign[]} | null;
    const campaigns = payload?.campaigns || [];

    setRows(campaigns);
    setRates(Object.fromEntries(
      campaigns.map(row => [row.id,row.rate == null ? "" : String(row.rate)])
    ));
    setModels(Object.fromEntries(
      campaigns.map(row => [row.id,row.pricing_model || "cpm"])
    ));
    setMessage("");
    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  },[days]);

  async function saveRate(id:string) {
    if (!supabase) return;

    const rate = Number(rates[id]);
    if (!Number.isFinite(rate) || rate < 0) {
      setMessage("সঠিক Rate লিখুন।");
      return;
    }

    setSaving(id);
    const {error} = await supabase.rpc("nb_admin_set_ad_rate",{
      p_campaign_id:id,
      p_pricing_model:models[id] || "cpm",
      p_rate:rate,
      p_currency:"BDT"
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Campaign rate সংরক্ষণ হয়েছে।");
      await loadData();
    }

    setSaving("");
  }

  return (
    <section className="cmsPanel" style={{marginTop:20}}>
      <div className="cmsAnalyticsHeading">
        <div>
          <h2>Estimated Ad Revenue</h2>
          <small>CPM / CPC ভিত্তিক আনুমানিক আয়</small>
        </div>

        <select
          value={days}
          onChange={e=>setDays(Number(e.target.value))}
          aria-label="Revenue period"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {message && <p role="status">{message}</p>}

      {loading ? <p>Loading revenue data...</p> : (
        <div style={{overflowX:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse"}}>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Impressions</th>
                <th>Clicks</th>
                <th>CTR</th>
                <th>Model</th>
                <th>Rate (BDT)</th>
                <th>Estimated Revenue</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row=>(
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{Number(row.impressions).toLocaleString()}</td>
                  <td>{Number(row.clicks).toLocaleString()}</td>
                  <td>{Number(row.ctr).toFixed(2)}%</td>
                  <td>
                    <select
                      value={models[row.id] || "cpm"}
                      onChange={e=>setModels(old=>({
                        ...old,
                        [row.id]:e.target.value as "cpm"|"cpc"
                      }))}
                    >
                      <option value="cpm">CPM</option>
                      <option value="cpc">CPC</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={rates[row.id] ?? ""}
                      onChange={e=>setRates(old=>({
                        ...old,[row.id]:e.target.value
                      }))}
                      style={{width:95}}
                      aria-label={`Rate for ${row.name}`}
                    />
                  </td>
                  <td>
                    {Number(row.estimated_revenue).toLocaleString(
                      "en-BD",
                      {style:"currency",currency:row.currency || "BDT"}
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={saving===row.id}
                      onClick={()=>void saveRate(row.id)}
                    >
                      {saving===row.id ? "Saving..." : "Save"}
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={8}>কোনো Campaign পাওয়া যায়নি।</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="cmsAnalyticsNote">
        Revenue হলো নির্ধারিত CPM/CPC rate অনুযায়ী আনুমানিক হিসাব;
        এটি প্রকৃত advertiser payment বা verified income নয়।
      </p>
    </section>
  );
}
