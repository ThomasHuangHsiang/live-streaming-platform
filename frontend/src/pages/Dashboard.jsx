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

// 將實歲年齡歸類到固定 5 個區間
function classifyAge(age) {
  if (age < 18) return "未滿 18";
  if (age <= 24) return "18-24";
  if (age <= 34) return "25-34";
  if (age <= 44) return "35-44";
  return "45 以上";
}

// 解析西元出生年 (birthyear) 或年齡區間字串，轉為固定順序的長條圖資料
function buildAgeData(stats) {
  const buckets = {
    "未滿 18": 0,
    "18-24": 0,
    "25-34": 0,
    "35-44": 0,
    "45 以上": 0,
  };

  if (!stats || typeof stats !== "object") {
    return AGE_ORDER.map((age) => ({ age, count: 0 }));
  }

  const currentYear = new Date().getFullYear();

  const resolveBucket = (rawKey) => {
    if (rawKey === null || rawKey === undefined || rawKey === "") return null;
    const str = String(rawKey).trim();

    // 1. 若為純數字（西元出生年如 2005，或已算好的歲數如 21）
    if (/^\d+$/.test(str)) {
      const num = Number(str);
      if (num >= 1900 && num <= currentYear) {
        return classifyAge(currentYear - num);
      }
      if (num >= 0 && num <= 130) {
        return classifyAge(num);
      }
      return null;
    }

    // 2. 若為區間字串（相容中英文、有無空格、底線或波浪號）
    const normalized = str.replace(/\s+/g, "").replace(/[_~]/g, "-").toUpperCase();
    if (["未滿18", "<18", "UNDER-18", "UNDER18", "0-17"].includes(normalized)) return "未滿 18";
    if (["18-24", "AGE-18-24"].includes(normalized)) return "18-24";
    if (["25-34", "AGE-25-34"].includes(normalized)) return "25-34";
    if (["35-44", "AGE-35-44"].includes(normalized)) return "35-44";
    if (["45以上", "45+", "OVER-45", "45-PLUS", "AGE-45-PLUS"].includes(normalized)) return "45 以上";

    return null;
  };

  // 尋找 stats 中所有可能存放出生年或年齡統計的欄位
  const candidateKeys = [
    "ageGroups",
    "ages",
    "age",
    "ageDistribution",
    "ageRanges",
    "birthYears",
    "birthyears",
    "birthYear",
    "birthyear",
    ...Object.keys(stats).filter((k) => /age|birth|year/i.test(k)),
  ];
  const uniqueKeys = [...new Set(candidateKeys)];

  for (const field of uniqueKeys) {
    const source = stats[field];
    if (!source) continue;

    const tempBuckets = {
      "未滿 18": 0,
      "18-24": 0,
      "25-34": 0,
      "35-44": 0,
      "45 以上": 0,
    };
    let hasPositiveCount = false;

    if (Array.isArray(source)) {
      for (const item of source) {
        if (item === null || item === undefined) continue;
        // 原始年份陣列：[2005, 1998, ...]
        if (typeof item === "number" || typeof item === "string") {
          const b = resolveBucket(item);
          if (b) {
            tempBuckets[b] += 1;
            hasPositiveCount = true;
          }
          continue;
        }
        // 物件陣列：[{ birthyear: 2005, count: 3 }] 或 Prisma groupBy 的 _count 格式
        if (typeof item === "object") {
          const k = [
            item.birthyear,
            item.birthYear,
            item.year,
            item.ageGroup,
            item.age,
            item.range,
            item.group,
            item.bucket,
            item.key,
            item.name,
            item.label,
          ].find((v) => v !== undefined && v !== null);

          let c = item.count ?? item.value ?? item.total;
          if (c === undefined && item._count !== undefined) {
            c =
              typeof item._count === "number"
                ? item._count
                : typeof item._count === "object" && item._count !== null
                ? Object.values(item._count)[0]
                : 0;
          }

          const numCount = Number(c ?? 0);
          const b = resolveBucket(k);
          if (b && numCount > 0) {
            tempBuckets[b] += numCount;
            hasPositiveCount = true;
          }
        }
      }
    } else if (typeof source === "object") {
      // 物件格式：{ "2005": 3, "1999": 2 } 或 { "18-24": 3 }
      for (const [k, v] of Object.entries(source)) {
        const numCount = Number(v ?? 0);
        const b = resolveBucket(k);
        if (b && numCount > 0) {
          tempBuckets[b] += numCount;
          hasPositiveCount = true;
        }
      }
    }

    if (hasPositiveCount) {
      Object.assign(buckets, tempBuckets);
      break;
    }
  }

  return AGE_ORDER.map((age) => ({
    age,
    count: buckets[age] ?? 0,
  }));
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

  // 2. 年齡層長條圖資料（自動相容 birthyear 西元整數與分組區間，嚴格依照固定順序）
  const ageData = buildAgeData(stats);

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