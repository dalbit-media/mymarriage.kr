"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import styles from "./ir.module.css";

type ForecastYear = {
  year: string;
  lowStaff: number;
  baseStaff: number;
  lowOtherCosts: number;
  baseOtherCosts: number;
};

type MarketShareContextValue = {
  targetPercent: number;
  setTargetPercent: (value: number) => void;
};

const MarketShareContext = createContext<MarketShareContextValue | null>(null);
const defaultTargetPercent = 1;
const advertiserReferencePercent = 5;
const monthlyMembershipFee = 50_000;

export function MarketShareProvider({ children }: { children: ReactNode }) {
  const [targetPercent, setTargetPercent] = useState(defaultTargetPercent);

  return (
    <MarketShareContext.Provider value={{ targetPercent, setTargetPercent }}>
      {children}
    </MarketShareContext.Provider>
  );
}

function useMarketShareTarget() {
  const value = useContext(MarketShareContext);
  if (!value) {
    throw new Error("MarketShareProvider is required for the growth scenario.");
  }
  return value;
}

export function MarketShareHero({ marketSize }: { marketSize: number }) {
  const targetMau = Math.round(marketSize * defaultTargetPercent / 100);

  return (
    <aside
      className={styles.heroMarketPanel}
      aria-label={`5년차 MAU 목표 ${defaultTargetPercent}%, ${targetMau.toLocaleString("ko-KR")}명`}
    >
      <div className={styles.heroMarketHeading}>
        <span>5년차 MAU 목표</span>
        <strong>{defaultTargetPercent}%</strong>
      </div>
      <div className={styles.marketMosaic} aria-hidden="true">
        {Array.from({ length: 100 }, (_, index) => (
          <span className={index < defaultTargetPercent ? styles.marketMosaicActive : undefined} key={index} />
        ))}
      </div>
      <div className={styles.heroMarketFigures}>
        <p><strong>{targetMau.toLocaleString("ko-KR")}</strong><span>월간 활성 목표</span></p>
        <i aria-hidden="true" />
        <p><strong>{(marketSize / 1_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 3 })}M</strong><span>결혼 의향 시장</span></p>
      </div>
    </aside>
  );
}

const annualAdRevenue = (advertisers: number, dailyBid: number, paidDaysPerMonth: number) =>
  advertisers * dailyBid * paidDaysPerMonth * 12;

function MarketShareSlider({ marketSize }: { marketSize: number }) {
  const { targetPercent, setTargetPercent } = useMarketShareTarget();
  const targetMau = Math.round(marketSize * targetPercent / 100);
  const fillPercent = ((targetPercent - 1) / 4) * 100;

  return (
    <div className={styles.forecastTarget}>
      <div className={styles.forecastTargetHeading}>
        <h3>5년차 MAU 목표</h3>
        <p>점유율을 바꾸면 MAU와 매출·비용 시나리오가 함께 바뀝니다.</p>
        <strong>{targetMau.toLocaleString("ko-KR")}명 <span>5년차 MAU 목표</span></strong>
      </div>
      <div className={styles.targetSlider}>
        <label htmlFor="market-share-target">
          <span>잠재시장 점유율</span>
          <output htmlFor="market-share-target" aria-live="polite">{targetPercent}%</output>
        </label>
        <input
          id="market-share-target"
          type="range"
          min={1}
          max={5}
          step={1}
          value={targetPercent}
          aria-label="5년차 잠재시장 점유 목표"
          aria-valuetext={`${targetPercent}%`}
          style={{ background: `linear-gradient(90deg, #ae4f77 ${fillPercent}%, #e8dce0 ${fillPercent}%)` }}
          onChange={(event) => setTargetPercent(Number(event.currentTarget.value))}
        />
        <div className={styles.targetSliderScale}><span>1%</span><span>5%</span></div>
      </div>
    </div>
  );
}

const formatRevenue = (won: number) => {
  const eok = won / 100_000_000;
  return eok >= 1
    ? `${eok.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억`
    : `${Math.round(won / 10_000).toLocaleString("ko-KR")}만`;
};

type ProjectionKind = "membership" | "advertising" | "total" | "cost";

function ProjectionCell({
  low,
  base,
  max,
  kind,
}: {
  low: number;
  base: number;
  max: number;
  kind: ProjectionKind;
}) {
  const barClass = {
    membership: styles.membershipBar,
    advertising: styles.advertisingBar,
    total: styles.totalBar,
    cost: styles.costBar,
  }[kind];

  return (
    <div className={styles.projectionCell}>
      <strong>{formatRevenue(low)}–{formatRevenue(base)} 원</strong>
      <div className={`${styles.projectionTrack} ${barClass}`} aria-label={`보수적 ${formatRevenue(low)}원, 기준 ${formatRevenue(base)}원`}>
        <span className={styles.projectionBase} style={{ width: `${(base / max) * 100}%` }} />
        <span className={styles.projectionLow} style={{ width: `${(low / max) * 100}%` }} />
      </div>
    </div>
  );
}

export function GrowthFinanceDashboard({
  forecast,
  marketSize,
}: {
  forecast: readonly ForecastYear[];
  marketSize: number;
}) {
  const { targetPercent } = useMarketShareTarget();
  const targetMarketShare = targetPercent / 100;
  const targetMau = Math.round(marketSize * targetMarketShare);
  const advertiserReferenceMau = Math.round(marketSize * advertiserReferencePercent / 100);
  const targetAdvertiserScale = targetMau / advertiserReferenceMau;
  const targetLowAdvertisers = Math.round(1_000 * targetAdvertiserScale);
  const targetBaseAdvertisers = Math.round(2_000 * targetAdvertiserScale);

  const projections = forecast.map((item, index) => {
    const mauAtYearEnd = Math.round(targetMau * (index + 1) / forecast.length);
    const previousMau = Math.round(targetMau * index / forecast.length);
    const averageMau = Math.round((previousMau + mauAtYearEnd) / 2);
    const lowPaidMembers = Math.round(averageMau * 0.05);
    const basePaidMembers = Math.round(averageMau * 0.1);
    const lowMembershipRevenue = lowPaidMembers * monthlyMembershipFee * 12;
    const baseMembershipRevenue = basePaidMembers * monthlyMembershipFee * 12;
    const adScale = averageMau / targetMau;
    const lowAdvertisers = Math.round(targetLowAdvertisers * adScale);
    const baseAdvertisers = Math.round(targetBaseAdvertisers * adScale);
    const lowAdRevenue = annualAdRevenue(lowAdvertisers, 20_000, 20);
    const baseAdRevenue = annualAdRevenue(baseAdvertisers, 28_000, 26);
    const lowOperatingCost = item.lowStaff * 45_000_000 + item.lowOtherCosts + lowMembershipRevenue * 0.025;
    const baseOperatingCost = item.baseStaff * 55_000_000 + item.baseOtherCosts + baseMembershipRevenue * 0.025;

    return {
      ...item,
      averageMau,
      lowPaidMembers,
      basePaidMembers,
      lowMembershipRevenue,
      baseMembershipRevenue,
      lowAdRevenue,
      baseAdRevenue,
      lowTotalRevenue: lowMembershipRevenue + lowAdRevenue,
      baseTotalRevenue: baseMembershipRevenue + baseAdRevenue,
      lowOperatingCost,
      baseOperatingCost,
    };
  });
  const yearFiveProjection = projections[projections.length - 1];
  const targetLowMonthlyMembershipRevenue = Math.round(targetMau * 0.05) * monthlyMembershipFee;
  const targetBaseMonthlyMembershipRevenue = Math.round(targetMau * 0.1) * monthlyMembershipFee;
  const targetLowMembershipRevenue = targetLowMonthlyMembershipRevenue * 12;
  const targetBaseMembershipRevenue = targetBaseMonthlyMembershipRevenue * 12;
  const targetLowAdRevenue = annualAdRevenue(targetLowAdvertisers, 20_000, 20);
  const targetBaseAdRevenue = annualAdRevenue(targetBaseAdvertisers, 28_000, 26);
  const targetLowTotalRevenue = targetLowMembershipRevenue + targetLowAdRevenue;
  const targetBaseTotalRevenue = targetBaseMembershipRevenue + targetBaseAdRevenue;
  const maxScale = Math.max(...projections.flatMap((item) => [item.baseTotalRevenue, item.baseOperatingCost]), targetBaseTotalRevenue);

  return (
    <>
      <div className={styles.growthPlan}>
        <div>
          <h3>파트너 네트워크로 효율적인 회원 성장을 만듭니다</h3>
          <p>운영 목표: 파트너 공동 온라인·오프라인 프로그램과 콘텐츠로 신규 프로필을 모집하고, 가입→프로필 완성→유료 전환 퍼널과 유입당 비용을 추적합니다.</p>
        </div>
      </div>
      <MarketShareSlider marketSize={marketSize} />
      <section className={styles.financialForecast} aria-labelledby="financial-forecast-title">
        <header className={styles.financialHeader}>
          <h3 id="financial-forecast-title">5개년 연매출·운영비 시나리오<sup className={styles.citation}><a href="#ir-note-7">[7]</a></sup></h3>
          <div><span className={styles.conservativeKey} />보수적 <span className={styles.baseKey} />기준</div>
        </header>
        <div className={styles.financialHighlights}>
          <article className={styles.financialTargetHighlight}>
            <span>5년차 목표 MAU</span>
            <strong>{targetPercent}%</strong>
            <small>{targetMau.toLocaleString("ko-KR")}명 · 잠재시장 대비</small>
          </article>
          <article>
            <span>목표 MAU 도달 시 연환산 매출</span>
            <strong>₩{formatRevenue(targetLowTotalRevenue)}–₩{formatRevenue(targetBaseTotalRevenue)}</strong>
            <div className={`${styles.rangeMeter} ${styles.revenueMeter}`} aria-hidden="true">
              <i className={styles.rangeMeterBase} style={{ width: `${(targetBaseTotalRevenue / maxScale) * 100}%` }} />
              <i className={styles.rangeMeterLow} style={{ width: `${(targetLowTotalRevenue / maxScale) * 100}%` }} />
            </div>
            <small>목표 광고주 {targetLowAdvertisers.toLocaleString("ko-KR")}–{targetBaseAdvertisers.toLocaleString("ko-KR")}곳</small>
            <small>월 멤버십 ₩{formatRevenue(targetLowMonthlyMembershipRevenue)}–₩{formatRevenue(targetBaseMonthlyMembershipRevenue)} · 연 광고 ₩{formatRevenue(targetLowAdRevenue)}–₩{formatRevenue(targetBaseAdRevenue)}</small>
          </article>
          <article>
            <span>5년차 예상 운영비</span>
            <strong>₩{formatRevenue(yearFiveProjection.lowOperatingCost)}–₩{formatRevenue(yearFiveProjection.baseOperatingCost)}</strong>
            <div className={`${styles.rangeMeter} ${styles.costMeter}`} aria-hidden="true">
              <i className={styles.rangeMeterBase} style={{ width: `${(yearFiveProjection.baseOperatingCost / maxScale) * 100}%` }} />
              <i className={styles.rangeMeterLow} style={{ width: `${(yearFiveProjection.lowOperatingCost / maxScale) * 100}%` }} />
            </div>
            <small>인원 {yearFiveProjection.lowStaff}–{yearFiveProjection.baseStaff}명 · 연간 비용 시나리오</small>
          </article>
        </div>
        <div className={styles.tableWrap}>
          <table className={`${styles.forecastTable} ${styles.projectionTable}`}>
            <thead><tr><th>시점</th><th>평균 MAU / 유료 월회원</th><th>멤버십 연매출</th><th>광고 연매출</th><th>총 연매출</th><th>운영비</th></tr></thead>
            <tbody>
              {projections.map((item) => (
                <tr key={item.year}>
                  <th>{item.year}</th>
                  <td>{item.averageMau.toLocaleString("ko-KR")}<small>유료 {item.lowPaidMembers.toLocaleString("ko-KR")}–{item.basePaidMembers.toLocaleString("ko-KR")}</small></td>
                  <td><ProjectionCell low={item.lowMembershipRevenue} base={item.baseMembershipRevenue} max={maxScale} kind="membership" /></td>
                  <td><ProjectionCell low={item.lowAdRevenue} base={item.baseAdRevenue} max={maxScale} kind="advertising" /></td>
                  <td><ProjectionCell low={item.lowTotalRevenue} base={item.baseTotalRevenue} max={maxScale} kind="total" /></td>
                  <td><ProjectionCell low={item.lowOperatingCost} base={item.baseOperatingCost} max={maxScale} kind="cost" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
