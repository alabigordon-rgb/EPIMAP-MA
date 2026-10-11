from __future__ import annotations

from typing import ClassVar, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

InitialState = float | list[float]
ContactSet = Literal["normal", "id_045m", "pd_122m", "sd_200m", "polymod"]
Solver = Literal["BDF", "RK45", "Radau", "LSODA"]


class ValidatedRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    max_output_points: ClassVar[int] = 20_000

    @model_validator(mode="after")
    def validate_budget_and_contacts(self):
        if (
            hasattr(self, "t_end")
            and self.t_end / self.output_step_days + 2 > self.max_output_points
        ):
            raise ValueError(
                f"Le calcul est limité à {self.max_output_points} points de sortie. "
                "Augmentez le pas de sortie ou réduisez l'horizon."
            )
        if hasattr(self, "contact_set"):
            contexts = {"all", "home", "school", "work"}
            contexts |= {"other"} if self.contact_set == "polymod" else {"public", "shop"}
            if self.context not in contexts:
                raise ValueError(f"Context '{self.context}' is unavailable for {self.contact_set}.")
        return self


class NationalSimulationRequest(ValidatedRequest):
    """Inputs accepted by the national simulation endpoint.

    A scalar initial value means "the same value in each of the 16 age classes".
    A list must contain exactly 16 non-negative values.

    ``context`` controls the contact matrix used by the simulation itself. ``all``
    reproduces the package's static scenario (sum of available contexts). Choosing
    a single context deliberately isolates that contact environment and must be
    interpreted as a scenario, not as observed surveillance data.
    """

    t_end: float = Field(180.0, gt=0, le=3650)
    output_step_days: float = Field(1.0, gt=0, le=30)
    beta: float = Field(0.0962, ge=0, le=1)
    gammaE: float = Field(1.0 / 14.0, gt=0, le=10)
    gammaI: float = Field(6.19e-4, ge=0, le=10)
    initial_exposed_per_age: InitialState = 0.0
    initial_infectious_per_age: InitialState = 1.0
    initial_recovered_per_age: InitialState = 0.0
    contact_set: ContactSet = "normal"
    context: str = "all"
    solver: Solver = "BDF"

    @field_validator(
        "initial_exposed_per_age",
        "initial_infectious_per_age",
        "initial_recovered_per_age",
    )
    @classmethod
    def validate_initial_state(cls, value: InitialState) -> InitialState:
        if isinstance(value, list):
            if len(value) != 16:
                raise ValueError("A per-age initial vector must contain exactly 16 values.")
            if any(v < 0 for v in value):
                raise ValueError("Initial values must be non-negative.")
            return value
        if value < 0:
            raise ValueError("Initial values must be non-negative.")
        return value

    @field_validator("context")
    @classmethod
    def validate_context_name(cls, value: str) -> str:
        allowed = {"all", "home", "school", "work", "public", "shop", "other"}
        if value not in allowed:
            raise ValueError(f"Unknown contact context: {value}")
        return value


class RegionOverride(ValidatedRequest):
    """What a user may correct for one region before launching.

    The scientific package carries no regional transmission estimate, and the
    interface's ``r0Local`` values are placeholders. Rather than pick a number
    on the user's behalf, the model runs on the national beta everywhere and
    lets whoever has better information say so, region by region.
    """

    region: str
    #: Local transmission rate. ``None`` keeps the national ``beta``.
    beta: float | None = Field(None, ge=0, le=1)
    #: Multiplier in [0, 1] on this region's exchanges. 0 isolates it entirely,
    #: which is how a regional travel restriction is expressed.
    mobility: float | None = Field(None, ge=0, le=1)


class RegionalSimulationRequest(NationalSimulationRequest):
    """Inputs of the metapopulation endpoint.

    Inherits every national field: the epidemiology is the same model, so it
    keeps one definition. What is added describes only the coupling between
    regions and where the epidemic starts.
    """

    max_output_points: ClassVar[int] = 5_000

    #: Daily share of the national population changing region. 0 runs the 12
    #: regions side by side without any contact between them.
    mobility_rate: float = Field(0.005, ge=0, le=0.5)
    #: Gravity exponents. 1 and 2 are the classic form: attraction grows with
    #: the product of populations, and falls with the square of distance.
    gravity_attraction: float = Field(1.0, ge=0, le=3)
    gravity_decay: float = Field(2.0, ge=0, le=4)

    #: ``focus`` puts the whole national initial state in ``seed_region``;
    #: ``proportional`` spreads it by population share.
    initial_distribution: Literal["proportional", "focus"] = "focus"
    seed_region: str | None = "casablanca-settat"

    regions: list[RegionOverride] = Field(default_factory=list)

    @field_validator("regions")
    @classmethod
    def validate_unique_regions(cls, value: list[RegionOverride]) -> list[RegionOverride]:
        seen = [r.region for r in value]
        duplicates = {r for r in seen if seen.count(r) > 1}
        if duplicates:
            raise ValueError(f"A region appears more than once: {sorted(duplicates)}")
        return value


# ── Options de calcul autres que les simulations SEIR ────────────────────────
# Ces trois-là ne produisent pas de trajectoire : la matrice de contact et la
# force d'infection sont des calculs instantanés, et le mode réseau compare des
# scénarios plutôt que d'en dérouler un seul. Leurs sorties n'ont donc ni pic,
# ni taux d'attaque, ni R effectif — les indicateurs supposent un axe temporel
# que deux d'entre elles n'ont pas.


class ContactMatrixRequest(ValidatedRequest):
    """Quelle matrice de contacts regarder.

    Deux familles seulement, comme demandé : les contacts normaux, et ceux
    sous distanciation. La distance reste un sous-choix parce que le paquet en
    fournit trois, et les confondre perdrait de l'information mesurée.
    """

    contact_set: ContactSet = "normal"
    context: str = "all"

    @field_validator("context")
    @classmethod
    def validate_context_name(cls, value: str) -> str:
        allowed = {"all", "home", "school", "work", "public", "shop", "other"}
        if value not in allowed:
            raise ValueError(f"Unknown contact context: {value}")
        return value


class ForceOfInfectionRequest(ContactMatrixRequest):
    """λᵢ = β · Σⱼ Cᵢⱼ · (Iⱼ/Nⱼ), à un instant donné.

    ``prevalence_per_age`` suit la convention des conditions initiales du
    projet : un scalaire vaut pour les 16 classes, une liste en donne 16.
    """

    beta: float = Field(0.0962, ge=0, le=1)
    #: Iⱼ/Nⱼ, la fraction infectieuse de chaque classe d'âge.
    prevalence_per_age: InitialState = 0.01

    @field_validator("prevalence_per_age")
    @classmethod
    def validate_prevalence(cls, value: InitialState) -> InitialState:
        valeurs = value if isinstance(value, list) else [value]
        if isinstance(value, list) and len(value) != 16:
            raise ValueError("A per-age prevalence vector must contain exactly 16 values.")
        if any(v < 0 or v > 1 for v in valeurs):
            raise ValueError("A prevalence is a fraction: it must lie between 0 and 1.")
        return value


class NetworkSimulationRequest(ValidatedRequest):
    """Le mode réseau du paquet : cinq contextes sociaux, huit scénarios.

    Le solveur n'est pas un choix de l'utilisateur. Mesuré : les trois solveurs
    implicites dépassent deux minutes sur le scénario de restriction des
    superpropagateurs, là où RK45 le traite en trois secondes. Laisser choisir
    reviendrait à proposer une option qui bloque.
    """

    max_output_points: ClassVar[int] = 5_000

    t_end: float = Field(180.0, gt=0, le=3650)
    output_step_days: float = Field(1.0, gt=0, le=30)
    beta: float = Field(0.0962, ge=0, le=1)
    gammaE: float = Field(1.0 / 14.0, gt=0, le=10)
    gammaI: float = Field(6.19e-4, ge=0, le=10)
    #: Jeu de contacts appliqué aux scénarios de distanciation.
    distancing_contact_set: Literal["id_045m", "pd_122m", "sd_200m"] = "sd_200m"
    #: Part de chaque classe d'âge qui change de contexte par jour.
    base_flow_rate: float = Field(0.25, ge=0, le=1)


class CrowdContactsRequest(ValidatedRequest):
    """Matrices de contacts par dynamique de foule (Kanté et al. 2024).

    Les matrices sont celles que l'article a calculées et que le paquet porte
    déjà : rien n'est intégré, seule la distanciation comparée aux contacts
    normaux se choisit. 2 m est la situation de l'article ; 1,22 m et 0,45 m
    sont les variantes uniformes du paquet, exploratoires.
    """

    distancing_contact_set: Literal["sd_200m", "pd_122m", "id_045m"] = "sd_200m"


#: Au-delà, un calcul occuperait son thread trop longtemps : la grille de
#: référence refait la simulation seize fois. ~1 s par simulation à ce plafond.
VIRAL_MAX_PAS = 100_000


class ViralDynamicsRequest(ValidatedRequest):
    """Dynamique virale intra-hôte à réponse immunitaire retardée.

    Lamghari & Jebrane (2026), MBE 23(6) — DOI 10.3934/mbe.2026066. Les noms
    sont les symboles du fichier de paramètres remis avec le modèle, et les
    valeurs par défaut celles de l'article (Tableau 3, Annexe A1).
    """

    reponse_immunitaire: Literal["Linéaire", "Michaelis-Menten", "Hill-type", "Switch-like"] = (
        "Hill-type"
    )
    profil_exposition: Literal["Constante", "Périodique", "Événementielle", "Adaptative"] = (
        "Périodique"
    )
    r: float = Field(2.8, gt=0, le=20)
    gamma: float = Field(0.25, ge=0, le=20)
    tau: float = Field(2.0, gt=0, le=100)
    rho: float = Field(0.35, ge=0, le=20)
    C0: float = Field(0.01, ge=0, le=10)
    K: float = Field(0.5, gt=0, le=10)
    n: float = Field(4.0, gt=0, le=20)
    kappa: float = Field(10.0, gt=0, le=200)
    C_etoile: float = Field(0.5, ge=0, le=10)
    C0_exp: float = Field(1.0, ge=0, le=10)
    T: float = Field(10.0, gt=0, le=365)
    niveau_moy: float = Field(0.75, ge=0, le=10)
    amp: float = Field(0.25, ge=0, le=10)
    t_e: list[float] = Field(default_factory=lambda: [10.0, 30.0], min_length=1, max_length=20)
    sigma: float = Field(1.0, gt=0, le=100)
    alpha: float = Field(0.5, ge=0, le=100)
    T_sim: float = Field(100.0, gt=0, le=1000)
    dt: float = Field(0.01, ge=0.001, le=1)

    @model_validator(mode="after")
    def validate_time_grid(self):
        if self.T_sim / self.dt > VIRAL_MAX_PAS:
            raise ValueError(
                f"Le calcul est limité à {VIRAL_MAX_PAS} pas de temps. "
                "Augmentez le pas ou réduisez la durée de simulation."
            )
        # Le solveur de l'auteur lit C(t - τ) dans l'historique déjà calculé :
        # un retard plus court qu'un pas lirait une valeur pas encore intégrée.
        if self.tau < self.dt:
            raise ValueError("Le retard immunitaire doit couvrir au moins un pas de temps.")
        if self.tau >= self.T_sim:
            raise ValueError("Le retard immunitaire doit être plus court que la simulation.")
        return self
