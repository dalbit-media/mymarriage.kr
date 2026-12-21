import type { Metadata } from "next";
import { ArrowUpRight, ChartNoAxesCombined, Check, Clock3, Infinity as InfinityIcon, Link2, ShieldCheck, TrendingUp, Users } from "lucide-react";
import Link from "next/link";
import { getDatabase } from "../../lib/database";
import { membershipPlans, partnerCommissionRate } from "../../lib/payment-plans";
import { getCurrentUser } from "../../lib/session";
import BrandLogo from "../brand-logo";
import ShareButton from "../share-button";
import { socialMetadata } from "../social-preview";
import JoinButton from "./join-button";
import styles from "./partner.module.css";

const commissionPercent = Math.round(partnerCommissionRate * 100);
const monthlyPrice = membershipPlans["1month"].price;
const earningsScenarios = [
  { members: 10, bonusQuarters: 0 },
  ...Array.from({ length: 40 }, (_, index) => ({ members: (index + 1) * 250, bonusQuarters: index + 1 + (index === 39 ? 2 : 0) })),
];
const description = "나만의 소개 링크를 공유하며 쉽게 시작하는 나의결혼 파트너 프로그램. 소개 고객의 유료 결제에 평생 최소 10% 커미션을 제공합니다.";

export const metadata: Metadata = {
  title: "파트너 프로그램 · 내 속도로 쌓는 장기 비즈니스",
  description,
  alternates: { canonical: "/partner" },
  ...socialMetadata({ title: "나의결혼 파트너 프로그램", description, path: "/partner", imagePath: "/partner/opengraph-image" }),
};

const benefits = [
  { icon: Clock3, title: "내 일정, 내 속도로", text: "본업과 일상을 유지하면서 시작하세요. 콘텐츠, 커뮤니티, 지인 소개 등 나에게 맞는 방식과 활동 규모를 선택할 수 있습니다." },
  { icon: InfinityIcon, title: "한 번의 소개, 오래가는 관계", text: "소개 고객과의 연결에는 기간 제한이 없습니다. 코드 없는 재결제에는 기존 소개 관계가 적용됩니다." },
  { icon: ChartNoAxesCombined, title: "숫자로 확인하는 운영", text: "소개 링크, 신규 가입, 프로필 작성, 결제와 수수료 적립·지급 현황을 파트너 센터에서 확인하세요." },
  { icon: ShieldCheck, title: "신뢰를 지키는 소개", text: "서비스의 장점과 이용 조건을 정직하게 안내하세요. 파트너 센터에는 고객의 상세 프로필과 연락처가 공개되지 않습니다." },
];

const steps = [
  { title: "파트너 계정 만들기", text: "이메일·휴대전화 또는 소셜 계정으로 가입하고 파트너 등록을 완료하세요. 매칭 프로필 작성은 필요하지 않습니다." },
  { title: "내 소개 링크 받기", text: "파트너 센터에서 나만의 링크를 확인하고, 소개 활동에 사용할 채널과 방식을 정하세요." },
  { title: "필요한 사람에게 소개하기", text: "진지한 만남을 찾는 고객에게 서비스와 유료 멤버십 조건을 설명하고 소개 링크를 공유하세요." },
  { title: "성과와 커미션 확인하기", text: "소개 고객의 가입·프로필·결제 흐름을 확인하고, 적립된 수수료와 지급 내역을 관리하세요." },
];

const questions = [
  { question: "평생 커미션은 어떤 의미인가요?", answer: "한 번 연결된 소개 관계에 기간 제한을 두지 않는다는 뜻입니다. 코드 없이 결제하면 연결된 파트너에게, 프로모션 코드를 적용하면 해당 코드의 파트너에게 그 결제의 커미션이 적립됩니다. 무료 이용이나 미결제 기간에는 커미션이 발생하지 않습니다." },
  { question: "매달 자동으로 결제되고 수익이 보장되나요?", answer: "아닙니다. 현재 멤버십은 1개월권·3개월권·6개월권이며 자동 갱신 상품이 아닙니다. 커미션은 실제로 승인된 결제가 있어야 발생합니다. 고객 수와 유지 기간, 결제 여부에 따라 수익이 달라지며 고정 수입이나 수익을 보장하지 않습니다." },
  { question: "소개 링크와 프로모션 코드는 어떻게 적용되나요?", answer: "소개 링크 방문 후 30일 안에 신규 가입하면 첫 소개 관계가 연결됩니다. 기존 회원도 코드를 적용할 수 있으며, 코드가 적용된 결제의 커미션은 코드 파트너에게 적립됩니다. 기존 소개 관계는 변경되지 않습니다." },
  { question: "우수 성과 파트너의 추가 커미션은 어떻게 적용되나요?", answer: "유료 전환, 고객 유지와 소개 품질 등을 검토해 우수 성과 파트너에게 기본 커미션 외 추가 커미션을 제공합니다. 우대율과 적용 조건은 개별 안내하며, 안내된 비율은 이후 승인된 결제에 적용됩니다. 기본 커미션은 최소 10%입니다." },
  { question: "파트너 등록 비용이나 매칭 프로필이 필요한가요?", answer: "파트너 등록 자체에는 비용이 없고 매칭 프로필을 작성할 필요도 없습니다. 계정을 만들고 파트너 등록을 마치면 소개 링크와 파트너 센터를 이용할 수 있습니다." },
  { question: "정산과 고객 개인정보는 어디에서 확인하나요?", answer: "파트너 센터에서 수수료 적립, 지급 대기와 지급 완료 내역을 확인할 수 있습니다. 지급 일정과 세부 정산 조건은 별도 안내를 따릅니다. 고객은 익명 닉네임과 이용 진행 상태로 표시되며 상세 프로필과 연락처는 공개되지 않습니다." },
];

export default async function PartnerPage() {
  const user = await getCurrentUser();
  const registered = Boolean(user && getDatabase().prepare("SELECT 1 FROM partners WHERE user_id = ?").get(user.id));
  const action = registered
    ? <Link className={styles.primaryButton} href="/admin">내 파트너 센터 <ArrowUpRight size={18} aria-hidden="true"/></Link>
    : user ? <JoinButton /> : <Link className={styles.primaryButton} href="/signup?next=%2Fpartner">파트너로 시작하기 <ArrowUpRight size={18} aria-hidden="true"/></Link>;

  return <div className={styles.page}>
    <header className={styles.header}>
      <BrandLogo/>
      <nav aria-label="파트너 프로그램 안내"><a href="#opportunity">파트너의 장점</a><a href="#commission">수익 구조</a><a href="#how">시작 방법</a><a href="#faq">자주 묻는 질문</a></nav>
      <Link className={styles.headerAction} href={registered ? "/admin" : "#start"}>{registered ? "파트너 센터" : "시작하기"}<ArrowUpRight size={16} aria-hidden="true"/></Link>
    </header>
    <main>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>NAUI GYEOL · PARTNER PROGRAM</p>
          <h1>링크 공유로 시작해,<br/><em>평생 커미션을</em><br/>쌓아가는 비즈니스.</h1>
          <p className={styles.lead}>파트너 등록 후 나만의 소개 링크를 공유하세요. 소개 관계 또는 프로모션 코드로 귀속된 유료 결제에 커미션이 적립됩니다. 본업과 일상에 맞춰 내 속도로 오래 이어가세요.</p>
          <div className={styles.actions}>{action}<a className={styles.textLink} href="#commission">커미션 구조 알아보기 <ArrowUpRight size={17} aria-hidden="true"/></a></div>
          <p className={styles.heroNote}><Check size={15} aria-hidden="true"/>무료 파트너 등록 <span/>매칭 프로필 작성 없이 시작</p>
          <ShareButton title="나의결혼 파트너 프로그램" description={description} path="/partner" />
          <p className={styles.shareNote}>이 링크는 파트너 프로그램 안내용입니다. 고객 소개 실적을 위한 나만의 링크는 파트너 센터에서 공유하세요.</p>
        </div>
        <aside className={styles.modelCard} aria-label="파트너 커미션 구조">
          <p>LONG-TERM PARTNERSHIP</p>
          <div className={styles.rate}><strong>{commissionPercent}<small>%+</small></strong><span>기본 커미션<br/><b>유료 결제마다</b></span></div>
          <div className={styles.relationship}><Link2 size={22} aria-hidden="true"/><div><strong>소개는 한 번, 관계는 오래</strong><p>소개 관계에는 기간 제한이 없습니다.</p></div></div>
          <ol className={styles.timeline}><li><span>첫 유료 결제</span><b>커미션 적립</b></li><li><span>다음 유료 결제</span><b>다시 적립</b></li><li><span>그 이후에도</span><InfinityIcon size={24} aria-label="소개 관계에 기간 제한 없음"/></li></ol>
          <p className={styles.rewardNote}><TrendingUp size={18} aria-hidden="true"/>우수 성과 파트너는 추가 커미션</p>
          <small className={styles.modelNote}>실제 유료 결제가 있는 기간에만 적립됩니다. 고정 수입을 보장하지 않습니다.</small>
        </aside>
      </section>
      <div className={styles.promiseStrip}><span><Clock3 size={19} aria-hidden="true"/>내 일정에 맞춘 활동</span><span><InfinityIcon size={19} aria-hidden="true"/>평생 이어지는 소개 관계</span><span><TrendingUp size={19} aria-hidden="true"/>성과에 따른 추가 보상</span></div>
      <section className={styles.section} id="opportunity">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>BUILD AT YOUR OWN PACE</p><h2>빠른 성과보다,<br/>꾸준히 쌓이는 관계의 가치.</h2><p>작게 시작하고, 나에게 맞는 방식으로 키워가세요. 결혼을 진지하게 고민하는 고객에게 필요한 서비스를 연결하는 일입니다.</p></div>
        <div className={styles.benefitGrid}>{benefits.map(({icon:Icon,title,text})=><article key={title}><Icon size={26} aria-hidden="true"/><h3>{title}</h3><p>{text}</p></article>)}</div>
        <div className={styles.audience}><Users size={27} aria-hidden="true"/><div><h3>사람과 신뢰를 연결하는 분께 잘 맞습니다.</h3><p>커뮤니티 운영자, 콘텐츠 크리에이터, 결혼·라이프스타일 분야 종사자, 그리고 주변의 진지한 만남을 응원하는 분까지. 고객에게 도움이 되는 소개부터 시작하세요.</p></div></div>
      </section>
      <section className={`${styles.section} ${styles.commissionSection}`} id="commission">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>CLEAR REWARDS, LONG-TERM VALUE</p><h2>유료 이용 개월에 대해<br/>평생 최소 {commissionPercent}% 커미션.</h2><p>승인된 유료 결제에 적립되며 무료·미결제 기간은 제외됩니다. 코드가 적용된 결제는 코드 파트너에게, 코드 없는 결제는 기존 소개 파트너에게 귀속됩니다.</p></div>
        <div className={styles.commissionGrid}>
          <article className={styles.baseCard}><span>모든 파트너의 기본</span><strong>{commissionPercent}%<small>최소 커미션</small></strong><ul><li><Check size={16} aria-hidden="true"/>소개 관계에 기간 제한 없음</li><li><Check size={16} aria-hidden="true"/>1개월권·3개월권·6개월권 결제 적용</li><li><Check size={16} aria-hidden="true"/>유료 재결제에도 적용</li></ul></article>
          <article className={styles.performanceCard}><TrendingUp size={28} aria-hidden="true"/><span>우수 성과 파트너</span><h3>좋은 성과에는<br/>더 높은 커미션.</h3><p>유료 전환, 고객 유지와 소개 품질을 검토해 기본 커미션에 추가 보상을 제공합니다. 우대율과 적용 조건은 개별 안내하며, 기본 {commissionPercent}%는 유지됩니다.</p><small>추가 커미션은 안내된 비율로 이후 승인된 결제에 적용됩니다.</small></article>
        </div>
        <div className={styles.earnings}>
          <div className={styles.earningsHeading}><p className={styles.eyebrow}>EARNINGS EXAMPLES</p><h3>활성 고객 수에 따른 예상 수수료</h3><p>월 결제 고객 250명마다 예시 보너스가 0.25%p씩 증가하며, 10,000명 이상에서는 달성 보너스 0.50%p를 더해 총 20.50%가 됩니다. 그 이상의 실적에 대한 추가 보너스는 별도 협의합니다.<br/>각 단계의 최소 고객이 매달 1개월권 {monthlyPrice.toLocaleString("ko-KR")}원을 결제하고 같은 실적이 12개월 유지되는 경우를 가정합니다.<br/>표의 금액은 세전입니다.<br/><strong>추가 보너스는 성과 검토 후 승인되며 자동 적용되지 않습니다.</strong></p></div>
          <p className={styles.tableHint}>표를 상하좌우로 스크롤하여 모든 단계를 확인하세요.</p>
          <div className={styles.earningsTableWrap} role="region" aria-label="예상 수수료 표" tabIndex={0}>
            <table className={styles.earningsTable}>
              <caption>소개 고객 수와 가정한 추가 커미션에 따른 예상 수수료</caption>
              <thead><tr><th scope="col">월 결제 고객</th><th scope="col">예시 보너스</th><th scope="col">가정한 총 비율</th><th scope="col">월 예상 수수료</th><th scope="col">연 예상 수수료</th></tr></thead>
              <tbody>{earningsScenarios.map(({members,bonusQuarters})=>{
                const totalQuarters=commissionPercent*4+bonusQuarters;
                const monthly=members*Math.floor(monthlyPrice*totalQuarters/400);
                return <tr key={members}><th scope="row">{members.toLocaleString("ko-KR")}명{bonusQuarters>0?" 이상":""}</th><td>+{(bonusQuarters/4).toFixed(2)}%p</td><td>{(totalQuarters/4).toFixed(2)}%</td><td>{monthly.toLocaleString("ko-KR")}원</td><td>{(monthly*12).toLocaleString("ko-KR")}원</td></tr>;
              })}</tbody>
            </table>
          </div>
        </div>
        <p className={styles.finePrint}>보너스는 계산을 위한 제안 예시이며 고객 수에 따라 자동 적용되지 않습니다. 실제 우대율은 성과 검토 후 개별 안내하며, 승인된 비율은 이후 결제에 적용됩니다. 표의 고객은 해당 월에 1개월권을 결제한 소개 고객이며, 예상액은 각 결제의 수수료를 원 단위로 내림하여 계산합니다. 연 예상액은 같은 고객 수와 비율이 12개월 유지된다는 가정입니다. 멤버십은 자동 갱신되지 않으며 수수료는 할인 후 실제 결제금액을 기준으로 적립됩니다. 코드가 적용된 결제는 코드 파트너에게, 코드 없는 결제는 기존 소개 파트너에게 귀속됩니다. 금액은 세전 추정 수수료로 급여나 수익을 보장하지 않습니다. 다른 파트너의 모집 자체에는 커미션이 발생하지 않습니다.</p>
      </section>
      <section className={styles.section} id="how">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>A SIMPLE START</p><h2>계정에서 첫 소개까지,<br/>복잡하지 않게.</h2></div>
        <ol className={styles.steps}>{steps.map((step,index)=><li key={step.title}><span>{String(index+1).padStart(2,"0")}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
        <div className={styles.centerNote}><ShieldCheck size={19} aria-hidden="true"/>고객의 상세 프로필과 연락처를 열람하지 않고도 소개와 성과 관리를 할 수 있습니다.</div>
      </section>
      <section className={`${styles.section} ${styles.faqSection}`} id="faq">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>BEFORE YOU BEGIN</p><h2>시작 전, 궁금한 점.</h2></div>
        <div className={styles.faq}>{questions.map(({question,answer})=><details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
      </section>
      <section className={styles.start} id="start"><p className={styles.eyebrow}>YOUR NEXT CHAPTER</p><h2>내가 만드는 좋은 연결,<br/>오래 이어지는 파트너십.</h2><p>계정을 만들고 나만의 소개 링크로 시작하세요.<br/>활동의 속도와 방식은 내가 정합니다.</p><div className={styles.actions}>{action}</div><small>파트너 등록은 무료입니다. 실제 유료 결제에 따라 커미션이 발생하며 수익은 보장되지 않습니다.</small></section>
    </main>
  </div>;
}
