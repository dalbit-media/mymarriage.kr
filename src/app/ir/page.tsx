import type { Metadata } from "next";
import Link from "next/link";
import { GrowthFinanceDashboard, MarketShareHero, MarketShareProvider } from "./growth-scenario";
import styles from "./ir.module.css";

export const metadata: Metadata = {
  title: "투자자 관계",
  description: "나의결혼의 고객, 제품, 검증 현황과 성장 계획을 소개합니다.",
  alternates: { canonical: "/ir" },
};

const forecast = [
  { year: "1년차", lowStaff: 1, baseStaff: 2, lowOtherCosts: 30_000_000, baseOtherCosts: 50_000_000 },
  { year: "2년차", lowStaff: 3, baseStaff: 5, lowOtherCosts: 60_000_000, baseOtherCosts: 100_000_000 },
  { year: "3년차", lowStaff: 6, baseStaff: 9, lowOtherCosts: 120_000_000, baseOtherCosts: 200_000_000 },
  { year: "4년차", lowStaff: 10, baseStaff: 15, lowOtherCosts: 200_000_000, baseOtherCosts: 350_000_000 },
  { year: "5년차", lowStaff: 15, baseStaff: 20, lowOtherCosts: 300_000_000, baseOtherCosts: 500_000_000 },
] as const;

const marriageIntentByAge = [
  { age: "19–29세", population: 3_803_000, label: "380만 3천 명", rate: "69.1%" },
  { age: "30–39세", population: 2_225_000, label: "222만 5천 명", rate: "64.5%" },
  { age: "40–49세", population: 653_000, label: "65만 3천 명", rate: "40.1%" },
  { age: "50–59세", population: 186_000, label: "18만 6천 명", rate: "19.9%" },
  { age: "60세 이상", population: 29_000, label: "2만 9천 명", rate: "7.1%" },
] as const;

const totalMarriageIntentMarket = 6_895_000;

export default function InvestorRelationsPage() {
  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.wordmark} href="/" aria-label="나의결혼 홈">나의결혼<span>.</span></Link>
        <span>INVESTOR BRIEF · 2026.12</span>
        <Link className={styles.serviceLink} href="/">서비스 보기 <span aria-hidden="true">↗</span></Link>
      </header>

      <MarketShareProvider>
        <main>
        <section className={styles.hero} aria-labelledby="ir-title">
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <p className={styles.kicker}>나의결혼 · INVESTOR RELATIONS</p>
              <h1 id="ir-title">더 합리적인 결혼 매칭,<br /><em>더 넓은 웨딩 네트워크.</em></h1>
              <p>회원이 직접 탐색하고 서로 선택하는 결혼 매칭 서비스와<br />웨딩 파트너를 연결하는 온라인 플랫폼입니다.</p>
              <Link href="/">서비스 둘러보기 <span aria-hidden="true">↗</span></Link>
            </div>
            <MarketShareHero marketSize={totalMarriageIntentMarket} />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="customer-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHeader}>
              <p className={styles.kicker}>CUSTOMER</p>
              <h2 id="customer-title">고객과 시장</h2>
            </header>
            <div className={styles.customerCards}>
              <article className={styles.card}>
                <h3>고객</h3>
                <p>결혼 의향이 있는 미혼 성인 전 연령층을 대상으로 합니다. 19–39세는 의향 인구의 약 87.4%를 차지하는 주요 수요층이며, 서비스 대상을 이 연령에 한정하지 않습니다.</p>
              </article>
              <article className={styles.card}>
                <h3>해결할 문제</h3>
                <p>결정사에서는 조건 중심 평가와 가입비 대비 서비스 가치가, 데이팅앱에서는 상대의 진정성·안전이 장벽입니다. 진지한 만남을 원해도 편하게 신뢰할 경로가 부족합니다.</p>
              </article>
            </div>
            <div className={styles.problemEvidence}>
              <article>
                <header className={styles.evidenceHeading}>
                  <div><span>인식 조사</span><h3>결정사 · 평가 방식<sup className={styles.citation}><a href="#ir-note-1">[1]</a></sup></h3></div>
                  <span>2025–26</span>
                </header>
                <div className={styles.evidenceLead}>
                  <strong>39.6%</strong>
                  <p>부정 응답자 중 ‘사람을 등급처럼 평가’할까 우려</p>
                </div>
                <div className={styles.evidenceRows}>
                  <p><span>가연 조사: 가입비 부담</span><strong>13.4%</strong></p>
                  <p><span>듀오 조사: 스펙 중심 판단</span><strong>48%</strong></p>
                  <p><span>듀오 조사: 비용 부담</span><strong>15%</strong></p>
                </div>
              </article>
              <article>
                <header className={styles.evidenceHeading}>
                  <div><span>실제 이용 경험자 조사</span><h3>결정사 · 가격과 가치<sup className={styles.citation}><a href="#ir-note-2">[2]</a></sup></h3></div>
                  <span>2020</span>
                </header>
                <div className={styles.evidenceLead}>
                  <strong>30.2%</strong>
                  <p>이용 경험자가 개선사항으로 ‘가입비 인하’를 선택</p>
                </div>
                <div className={styles.evidenceRows}>
                  <p><span>가격 만족도 · 하위 영역 중 최저</span><strong>3.25점</strong></p>
                  <p><span>조사 당시 평균 가입비</span><strong>119만 원</strong></p>
                  <p><span>약정 만남 횟수 확대 요구</span><strong>24.1%</strong></p>
                  <p><span>회원 검증체계 개선 요구</span><strong>23.5%</strong></p>
                  <p><span>2024년 상반기 피해구제 신청자 평균</span><strong>346.5만 원</strong></p>
                  <p><span>신청 1,188건 중 200–400만 원</span><strong>45.4%</strong></p>
                </div>
              </article>
              <article>
                <header className={styles.evidenceHeading}>
                  <div><span>복수응답 인식 조사</span><h3>데이팅앱 · 신뢰와 안전<sup className={styles.citation}><a href="#ir-note-3">[3]</a></sup></h3></div>
                  <span>2024</span>
                </header>
                <div className={styles.evidenceLead}>
                  <strong>55.5%</strong>
                  <p>앱에서 만나는 상대를 믿기 어렵다고 응답</p>
                </div>
                <div className={styles.evidenceRows}>
                  <p><span>이상한 사용자가 많을 것이라는 우려</span><strong>55.2%</strong></p>
                  <p><span>위험한 일을 당할 수 있다는 우려</span><strong>45.8%</strong></p>
                </div>
              </article>
              <article>
                <header className={styles.evidenceHeading}>
                  <div><span>20–30대 이용 행태 조사</span><h3>데이팅앱 · 이용 이탈<sup className={styles.citation}><a href="#ir-note-4">[4]</a></sup></h3></div>
                  <span>2025</span>
                </header>
                <div className={styles.evidenceLead}>
                  <strong>83.3%</strong>
                  <p>앱 사용 경험자 중 현재는 이용하지 않음</p>
                </div>
                <div className={styles.evidenceRows}>
                  <p><span>미사용 이유: 가벼운 만남 추구</span><strong>33.5%</strong></p>
                  <p><span>가짜 프로필 우려</span><strong>12.4%</strong></p>
                  <p><span>개인정보 노출 우려</span><strong>12.4%</strong></p>
                  <p><span>한 번도 안 쓴 응답자: 진지하지 않을 것</span><strong>31.8%</strong></p>
                </div>
              </article>
            </div>
            <div className={styles.marketInsight}>
              <strong>79.4%</strong>
              <span><b>자연스러운 만남 기회가 줄었다</b>고 응답했습니다. 또 73.2%는 어느 정도 검증된 상대를 원했습니다.<sup className={styles.citation}><a href="#ir-note-3">[3]</a></sup></span>
            </div>
            <div className={styles.marketPanel}>
              <div className={styles.marketHeading}>
                <div><h3>전국 결혼 의향 미혼 인구<sup className={styles.citation}><a href="#ir-note-5">[5]</a></sup></h3><p>19세 이상 전체 연령 · 2025년 조사</p></div>
                <span>연령별 시장 분포</span>
              </div>
              <div className={styles.marketHighlights}>
                <article><span>전체 결혼 의향 인구</span><strong>약 689만 5천 명</strong><small>미혼자 중 결혼 의향 57.8%</small></article>
                <article><span>19–39세 결혼 의향 인구</span><strong>602만 8천 명</strong><small>전체 의향 인구의 약 87.4%</small></article>
              </div>
              <div className={styles.marketTableWrap}>
                <table className={styles.marketTable}>
                  <thead><tr><th>연령</th><th>결혼 의향 인구</th><th>미혼자 중 의향률</th></tr></thead>
                  <tbody>
                    {marriageIntentByAge.map((item) => (
                      <tr key={item.age}>
                        <th>{item.age}</th>
                        <td><div className={styles.marketCount}><strong>{item.label}</strong><span><i style={{ width: `${(item.population / marriageIntentByAge[0].population) * 100}%` }} /></span></div></td>
                        <td>{item.rate}</td>
                      </tr>
                    ))}
                    <tr className={styles.marketTotal}><th>전체</th><td>약 689만 5천 명</td><td>57.8%</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tinted}`} aria-labelledby="product-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHeader}>
              <p className={styles.kicker}>PRODUCT & BUSINESS MODEL</p>
              <h2 id="product-title">제품과 차별점</h2>
            </header>
            <ol className={styles.journey}>
              <li><b>01</b><strong>프로필 작성</strong><span>가치관과 결혼 계획</span></li>
              <li><b>02</b><strong>상대 탐색</strong><span>프로필을 직접 비교</span></li>
              <li><b>03</b><strong>상호 관심</strong><span>수락 후 매칭 연결</span></li>
            </ol>
            <div className={styles.productDetails}>
              <article className={styles.detailCard}>
                <h3>요금과 경쟁<sup className={styles.citation}><a href="#ir-note-6">[6]</a></sup></h3>
                <p><strong>1개월 49,000원 · 3개월 132,300원 · 6개월 235,200원</strong>의 비자동갱신 이용권입니다.</p>
                <p>피치덱 기준 듀오·가연은 상담형, 커플닷넷·선우는 셀프형입니다. 나의결혼은 상세 프로필 탐색, 상호 관심, 추천 네트워크를 결합합니다.</p>
              </article>
              <article className={styles.detailCard}>
                <h3>온라인 웨딩 박람회<sup className={styles.citation}><a href="#ir-note-6">[6]</a></sup></h3>
                <p>현재 18개 분야의 업체 디렉터리와 직접·자동 입찰 데모가 있습니다. 다양한 규모의 웨딩업체가 셀프서비스 광고에 참여하는 모델을 지향합니다.</p>
                <p>자동 입찰은 카테고리 경쟁가와 업체별 한도를 반영합니다.</p>
              </article>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="partner-commission-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHeader}>
              <p className={styles.kicker}>PARTNER-LED, ASSET-LIGHT GROWTH</p>
              <h2 id="partner-commission-title">파트너 네트워크로 확장하는 자산 경량 모델</h2>
            </header>
            <p className={styles.partnerLead}>파트너가 기존 고객 접점에서 홍보와 프로필 모집을 주도하고, 회사는 공통 플랫폼·브랜드·캠페인을 제공합니다. 성과 연동 보상과 공동 프로그램으로 신규 지역 확장에 필요한 선불 광고비와 직영 영업 고정비를 억제하는 운영 모델을 지향합니다.</p>
            <div className={styles.partnerCommissionGrid}>
              <article className={`${styles.partnerCommissionCard} ${styles.partnerBaseRate}`}>
                <span>성과 연동 유입</span>
                <strong>10%+</strong>
                <p>추천 유료 멤버십 매출에 연동해 커미션을 지급합니다. 대규모 선불 광고비보다 실제 전환 성과에 맞춰 회원 획득 비용을 집행합니다.</p>
              </article>
              <article className={styles.partnerCommissionCard}>
                <span>파트너 기반 확장</span>
                <strong>지역별 고정비 완화</strong>
                <p>웨딩업체와 지역 커뮤니티의 기존 네트워크로 홍보와 회원 모집을 맡아, 자체 영업 인력을 모든 지역에 늘리지 않고 신규 수요를 발굴하는 것을 목표로 합니다.</p>
              </article>
              <article className={styles.partnerCommissionCard}>
                <span>공동 운영·품질 관리</span>
                <strong>중앙 플랫폼 + 현장 네트워크</strong>
                <p>회사는 파트너와 온라인 캠페인·오프라인 행사를 공동 운영하고, 가입·추천 성과를 한 플랫폼에서 관리합니다. 운영 방식을 재사용해 파트너 확대에 따른 추가 부담을 낮추는 모델을 지향합니다.</p>
              </article>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="traction-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHeader}>
              <p className={styles.kicker}>TRACTION & GROWTH</p>
              <h2 id="traction-title">현재 성과와 성장 계획</h2>
            </header>
            <div className={styles.metricGrid}>
              <article><strong>DAU / MAU</strong><span>미측정</span></article>
              <article><strong>매출 / MRR</strong><span>미공개</span></article>
              <article><strong>다음 검증</strong><span>4주 · 270만 원 예산안</span></article>
            </div>
            <p className={styles.pilotLine}>파일럿 목표: 접촉 100명 → 가입 40명 → 프로필 완성 30명 → 유료 8명 · 파트너 5명 · 추천 가입 10명</p>
            <GrowthFinanceDashboard forecast={forecast} marketSize={totalMarriageIntentMarket} />
          </div>
        </section>

        <section className={`${styles.section} ${styles.tinted}`} aria-labelledby="team-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHeader}>
              <p className={styles.kicker}>TEAM & FUNDING</p>
              <h2 id="team-title">팀과 실행 계획<sup className={styles.citation}><a href="#ir-note-8">[8]</a></sup></h2>
            </header>
            <div className={styles.teamGrid}>
              <article className={styles.card}><h3>대표</h3><p>제품 방향과 투자 유치 담당으로 제시됨.</p></article>
              <article className={styles.card}><h3>회원 성장 담당</h3><p>파일럿 회원 모집·응대·피드백 수집 역할.</p></article>
              <article className={styles.card}><h3>웨딩 파트너 담당</h3><p>업체 접촉과 박람회 참여 의향 확인 역할.</p></article>
            </div>
            <div className={styles.teamNote}>
              <p><strong>투자 제안:</strong> 1–3억 원 목표안. 제품·신뢰 안전성, 회원 획득, 파트너 마케팅과 유료 전환 검증에 사용합니다.</p>
            </div>
          </div>
        </section>
        <section className={styles.visionSection} aria-labelledby="vision-title">
          <div className={styles.visionInner}>
            <header>
              <p className={styles.kicker}>LONG-TERM VISION</p>
              <h2 id="vision-title">VIP 파트너에서 글로벌 결혼 매니지먼트 플랫폼으로<sup className={styles.citation}><a href="#ir-note-9">[9]</a></sup></h2>
            </header>
            <p className={styles.visionLead}>장기적으로 VIP 네트워크와 전문성을 보유한 엄선된 프리미엄 파트너와 함께 고가형 맞춤 매칭·결혼 준비 매니지먼트 서비스를 제공합니다. 반복 가능한 운영 체계를 만든 뒤, 현지 파트너와 해외 시장으로 확장하는 것이 비전입니다.</p>
            <div className={styles.visionSteps}>
              <article>
                <span>01 · PREMIUM SERVICE</span>
                <h3>고가형 맞춤 서비스</h3>
                <p>VIP 네트워크를 활용한 엄선 소개와 전담 매니지먼트로 프리미엄 수요를 검증합니다.</p>
              </article>
              <article>
                <span>02 · REPEATABLE MODEL</span>
                <h3>파트너 운영 표준화</h3>
                <p>파트너 품질·고객 경험·서비스 절차를 표준화해 반복 가능한 운영 체계를 구축합니다.</p>
              </article>
              <article>
                <span>03 · GLOBAL PLATFORM</span>
                <h3>글로벌 확장</h3>
                <p>현지 파트너와 언어·문화·웨딩 생태계를 맞춰 결혼 매니지먼트 서비스를 국가별로 확장합니다.</p>
              </article>
            </div>
          </div>
        </section>
        <section className={styles.sourceNotes} aria-labelledby="source-notes-title">
          <h2 id="source-notes-title">출처·산정 기준</h2>
          <ol>
            <li id="ir-note-1">결정사 인식: 가연·오픈서베이, 25–39세 미혼 500명(2026.01, 부정 응답자 이유 기준) <a href="https://www.getnews.co.kr/news/articleView.html?idxno=865713" target="_blank" rel="noreferrer">가연 조사</a>; 듀오, 미혼남녀 300명(2025, 이유 문항 분모 미표기) <a href="https://www.globalepic.co.kr/view.php?ud=2025042210012953909aeda69934_29" target="_blank" rel="noreferrer">듀오 조사</a>.</li>
            <li id="ir-note-2">결정사 가격: 한국소비자학회 이용자 324명(2020); 119만 원은 당시 평균. 피해구제 1,188건(2021–2024.06)은 전체 시장 가격 표본이 아닙니다. <a href="https://dspace.kci.go.kr/handle/kci/199176" target="_blank" rel="noreferrer">연구</a> · <a href="https://news.sbs.co.kr/news/endPage.do?news_id=N1007835435" target="_blank" rel="noreferrer">소비자원 통계 보도</a>.</li>
            <li id="ir-note-3">데이팅앱 인식: 엠브레인, 19–49세 미혼·돌싱 1,200명(2024). 인식 응답이며 실제 피해율이 아닙니다. <a href="https://www.trendmonitor.co.kr/tmweb/trend/allTrend/detail.do?bIdx=3155&trendType=CKOREA" target="_blank" rel="noreferrer">조사 결과</a>. 조사별 표본·문항이 달라 직접 비교할 수 없고, 서비스 수요나 지불 의향을 증명하지 않습니다.</li>
            <li id="ir-note-4">앱 이용 이탈: 사람인 비긴즈, 20–30대 553명(2025); 83.3%는 경험자 중 현재 미사용 비율, 미사용 이유는 현재 미사용자 기준, 31.8%는 앱 미사용 경험자 349명 기준입니다. <a href="https://www.fnnews.com/news/202508190920251502" target="_blank" rel="noreferrer">조사 보도</a>.</li>
            <li id="ir-note-5">시장 규모: 국가데이터처, 「2025 인구주택총조사 표본조사 결과」 <a href="https://mods.go.kr/board.es?act=view&bid=203&list_no=448072&mid=a10301010000" target="_blank" rel="noreferrer">공식 자료</a> · <a href="https://www.christiandaily.co.kr/news/167946" target="_blank" rel="noreferrer">보도</a>. 연령별 합계와 총계에 1천 명 차이가 있습니다.</li>
            <li id="ir-note-6">제품: <a href="/signup">현재 요금제</a> · <a href="/online-fair">입찰 데모</a>. 신뢰·안전·광고 결제는 미완성; 추천 결제에는 기본 10%가 적립되며 정산은 수동입니다. 파트너 기반 저비용 확장과 광고·영업 고정비 절감은 목표 모델로, 아직 검증 전이며 파일럿에서 유입당 비용과 프로필 완성률을 확인합니다. 성과별 상향 커미션과 공동 모집 프로그램의 세부 조건은 계약·정책으로 정합니다. 경쟁 비교는 독립 검증 전입니다.</li>
            <li id="ir-note-7">전망: MAU는 5년차 목표까지 매년 선형 증가하며, 연매출 표는 연중 평균 MAU를 적용합니다. 상단 연매출은 목표 MAU 도달 시 연환산. 멤버십은 유료 MAU 5–10% × 월 ₩50,000 × 12개월 유지 가정(현 1개월권 ₩49,000, 비자동갱신; 3개월 할인 미반영). 광고는 사용자 제공 100만 사업자 풀(미검증) 중 0.1–0.2%; 5% MAU 시 1,000–2,000곳이며 슬라이더에 비례해 조정합니다. 일 ₩20,000–₩28,000·월 20–26일 집행 가정. 단가는 <a href="#ir-note-6">입찰 데모</a> 기반이며 실제 계약가가 아닙니다. 인력 1–2명→15–20명(1인 연 ₩4,500만–₩5,500만), 인프라·마케팅·지원 등 비인건비 연 ₩3,000만–₩5억, 파트너 유입 멤버십 매출 25% × 기본 커미션 10%(성과 우대 제외)는 계획치입니다. 세금·결제 수수료·환불 제외; 실적·순이익 전망이 아닙니다.</li>
            <li id="ir-note-8">DAU/MAU·매출 실적과 팀 이력은 제공되지 않았습니다. 투자 제안 1–3억 원은 목표안이며 확정 약정이 아닙니다.</li>
            <li id="ir-note-9">장기 비전: VIP 네트워크 기반 고가 서비스와 해외 확장 계획입니다. 파트너 계약·서비스 출시·시장 수요는 아직 검증되지 않았으며, 5개년 전망에 포함하지 않았습니다.</li>
          </ol>
        </section>
        </main>
      </MarketShareProvider>
      <footer className={styles.footer}>
        <span>나의결혼 · 투자자 자료</span>
        <Link href="/online-fair">온라인 박람회 보기 <span aria-hidden="true">↗</span></Link>
      </footer>
    </div>
  );
}
