import { useLanguage } from "../../i18n/LanguageContext.js";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import VerifiedBadge from "../../components/ui/VerifiedBadge.jsx";
import { formatEGP } from "../../utils/formatEGP.js";

const MAX_SKILLS = 3;

export default function FreelancerCard({ person }) {
  const { t, locale } = useLanguage();

  const initials = person.displayName
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join("");
  const extraSkills = person.skills.length - MAX_SKILLS;
  return (
    <Card as="article" className="freelancer-card">
      <header className="freelancer-card__top">
        <div className="freelancer-card__avatar" aria-hidden="true">
          {initials}
        </div>
        <div>
          <h3>{person.displayName}</h3>
          <VerifiedBadge kind="student" />
        </div>
      </header>

      <ul
        className="freelancer-card__skills"
        aria-label={t("{value0}'s published service skills", {
          value0: person.displayName,
        })}
      >
        {person.skills.slice(0, MAX_SKILLS).map(({ id, label }) => (
          <li key={id}>{t(label)}</li>
        ))}
        {extraSkills > 0 && <li className="is-more">+{extraSkills}</li>}
        {!person.skills.length && <li>{t("Listed skills unavailable.")}</li>}
      </ul>

      <dl className="freelancer-card__facts">
        <div>
          <dt>{t("Starting at")}</dt>
          <dd>
            {person.startingPriceEGP === null
              ? t("Price unavailable")
              : formatEGP(person.startingPriceEGP, locale)}
          </dd>
        </div>
        <div>
          <dt>{t("Services")}</dt>
          <dd>{person.services.length}</dd>
        </div>
      </dl>

      <ul className="freelancer-card__services" aria-label={t("Explore matching services")}>
        {person.services.map(({ service, package: pack }) => (
          <li key={service.id}>
            <Link to={`/services/${service.id}`}>{service.title}</Link>
            <span>
              {pack
                ? `${formatEGP(pack.priceEGP, locale)} · ${pack.deliveryDays} ${t("days")}`
                : t("Starting package unavailable")}
            </span>
          </li>
        ))}
      </ul>

      <Link className="freelancer-card__cta" to={`/students/${person.id}`}>
        {t("View student profile")} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </Card>
  );
}
