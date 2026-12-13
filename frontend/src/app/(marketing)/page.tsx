import { MarketingRoot } from "../../components/marketing/MarketingRoot";
import { Header } from "../../components/marketing/Header";
import { Footer } from "../../components/marketing/Footer";
import { Hero } from "../../components/marketing/Hero";
import { Problem } from "../../components/marketing/sections/Problem";
import { Introducing } from "../../components/marketing/sections/Introducing";
import { RoleIntegrity } from "../../components/marketing/sections/RoleIntegrity";
import { EvaluationIntegrity } from "../../components/marketing/sections/EvaluationIntegrity";
import { DecisionTransparency } from "../../components/marketing/sections/DecisionTransparency";
import { WorkforceEquity } from "../../components/marketing/sections/WorkforceEquity";
import { Workflow } from "../../components/marketing/sections/Workflow";
import { Accountability } from "../../components/marketing/sections/Accountability";
import { Faq } from "../../components/marketing/sections/Faq";
import { FinalCta } from "../../components/marketing/sections/FinalCta";

export default function MarketingHomePage() {
  return (
    <MarketingRoot>
      <Header />
      <main id="main">
        <Hero />
        <Problem />
        <Introducing />
        <RoleIntegrity />
        <EvaluationIntegrity />
        <DecisionTransparency />
        <WorkforceEquity />
        <Workflow />
        <Accountability />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </MarketingRoot>
  );
}
