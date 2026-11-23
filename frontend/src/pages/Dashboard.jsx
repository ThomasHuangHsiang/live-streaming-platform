import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

const GENDER_ITEMS = [
  { key: "MALE", label: "男", color: "#3b82f6" },
  { key: "FEMALE", label: "女", color: "#ec4899" },
  { key: "OTHER", label: "其他", color: "#f59e0b" },
  { key: "UNDISCLOSED", label: "不透露", color: "#94a3b8" },
];

const AGE_ORDER = ["未滿 18", "18-24", "25-34", "35-44", "45 以上"];

const regionName = new Intl.DisplayNames(["zh-TW"], { type: "region" });

// 相容後端回傳物件 { key: count } 或陣列 [{ ..., count }] 兩種格式
function toCountMap(raw, keyFields) {
  const map = {};
  if (!raw) return map;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const k = keyFields.map((f) => item[f]).find((v) => v !== undefined);
      if (k !== undefined) map[k] = Number(item.count ?? item.value ?? 0);
    }
  } else if (typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      map[k] = Number(v ?? 0);
    }
  }
  return map;
}

export default function Dashboard() {
  const { user, loading } = useAuth();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setFetching(true);
    setError("");

    api(`/me/fan-stats?days=${days}`)
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "載入數據失敗");
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, days]);

  if (loading) return <div className="profile-loading">載入中…</div>;
  if (!user) return <Navigate to="/login" />;

  // 1. 性別圓餅圖資料（固定四類）
  const genderMap = toCountMap(stats?.gender, ["gender", "key", "name"]);
  const genderData = GENDER_ITEMS.map((g) => ({
    name: g.label,
    value: genderMap[g.key] ?? 0,
    color: g.color,
  }));

  // 2. 年齡層長條圖資料（嚴格依照固定順序，缺漏補 0）
  const rawAgeMap = toCountMap(stats?.ageGroups, ["ageGroup", "range", "group", "key", "name"]);
  const normalizedAgeMap = {
    ...rawAgeMap,
    "未滿 18": rawAgeMap["未滿 18"] ?? rawAgeMap["<18"] ?? 0,
    "45 以上": rawAgeMap["45 以上"] ?? rawAgeMap["45+"] ?? 0,
  };
  const ageData = AGE_ORDER.map((label) => ({
    age: label,
    count: normalizedAgeMap[label] ?? 0,
  }));

  // 3. 國家 / 地區橫向長條圖資料（人數由多到少排序，OTHERS 轉「其他」）
  const countryMap = toCountMap(stats?.countries, ["country", "code", "key", "name"]);
  const countryData = Object.entries(countryMap)
    .map(([code, count]) => {
      let label = code;
      if (code === "OTHERS" || code === "OTHER") {
        label = "其他";
      } else {
        try {
          label = regionName.of(code) || code;
        } catch {
          label = code;
        }
      }
      return { country: label, count };
    })
    .sort((a, b) => b.count - a.count);

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h2>📊 我的數據</h2>
        <select
          className="dashboard-select"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={7}>最近 7 天</option>
          <option value={30}>最近 30 天</option>
        </select>
      </div>

      {error && <p className="error-message">{error}</p>}

      {fetching ? (
        <div className="profile-loading">統計資料計算中…</div>
      ) : (
        stats && (
          <>
            {/* 上方兩張數字卡 */}
            <div className="dashboard-kpi-grid">
              <div className="dashboard-kpi-card">
                <span className="dashboard-kpi-label">觀眾人數</span>
                <strong className="dashboard-kpi-value">{stats.totalViewers ?? 0}</strong>
              </div>
              <div className="dashboard-kpi-card">
                <span className="dashboard-kpi-label">訪客人次</span>
                <strong className="dashboard-kpi-value">{stats.guestSessions ?? 0}</strong>
              </div>
            </div>

            {/* tooFew 為 true 時不畫圖 */}
            {stats.tooFew ? (
              <div className="dashboard-empty-card">
                觀眾還不到 5 位，暫時不顯示客群統計
              </div>
            ) : (
              <div className="dashboard-charts-grid">
                {/* 圖表 1：性別圓餅圖 */}
                <div className="dashboard-chart-card">
                  <h3>性別分布</h3>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={genderData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ name, percent }) =>
                          percent > 0 ? `${name} ${(percent * 100).toFixed(0)}%` : ""
                        }
                      >
                        {genderData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* 圖表 2：年齡層長條圖（固定橫軸順序） */}
                <div className="dashboard-chart-card">
                  <h3>年齡層分布</h3>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={ageData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="age" stroke="#cbd5e1" />
                      <YAxis allowDecimals={false} stroke="#cbd5e1" />
                      <Tooltip />
                      <Bar dataKey="count" name="人數" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* 圖表 3：國家 / 地區橫向長條圖 */}
                <div className="dashboard-chart-card dashboard-chart-wide">
                  <h3>國家 / 地區分布</h3>
                  <ResponsiveContainer width="100%" height={Math.max(260, countryData.length * 42)}>
                    <BarChart data={countryData} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" allowDecimals={false} stroke="#cbd5e1" />
                      <YAxis
                        type="category"
                        dataKey="country"
                        width={90}
                        stroke="#cbd5e1"
                      />
                      <Tooltip />
                      <Bar dataKey="count" name="人數" fill="#10b981" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}