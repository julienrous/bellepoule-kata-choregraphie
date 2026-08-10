import { z } from "zod";

const nullableNumber = z.number().finite().nullable();
const tieBreak = z
  .object({ critere: z.string().min(1), detail: z.string().min(1) })
  .strict()
  .nullable();
const personFields = {
  rang: z.number().int().positive().nullable(),
  statut: z.enum(["classe", "forfait", "abandon", "elimine"]),
  licence_ffe: z.string(),
  engage_via_extranet: z.boolean(),
  nom: z.string().min(1),
  prenom: z.string(),
  date_naissance: z.string().nullable(),
  sexe: z.string().nullable(),
  nationalite: z.string().nullable(),
  club: z.object({ nom: z.string(), code: z.string() }).strict(),
  ligue: z.string().nullable(),
  categorie_age: z.string(),
  surclassement: z.boolean(),
  note_finale: nullableNumber,
  note_finale_affichee: z.string().nullable(),
  penalites: z.array(
    z
      .object({
        type: z.string(),
        couleur: z.string().nullable(),
        motif: z.string(),
        points: z.number().finite(),
        vote: z
          .object({
            pour: z.number().int().nonnegative(),
            contre: z.number().int().nonnegative(),
          })
          .strict()
          .nullable(),
      })
      .strict(),
  ),
  bonifications: z.array(
    z.object({ type: z.string(), points: z.number().finite() }).strict(),
  ),
  departage: tieBreak,
};

const kataResult = z
  .object({
    ...personFields,
    entite: z.literal("individu"),
    notes: z
      .object({
        technique_sur_75: nullableNumber,
        engagement_sur_25: nullableNumber,
        note_sur_100_apres_malus: nullableNumber,
        detail_juges: z.array(
          z
            .object({
              slot: z.number().int().positive(),
              technique: nullableNumber,
              engagement: nullableNumber,
            })
            .strict(),
        ),
      })
      .strict()
      .nullable(),
  })
  .strict();

const choreoResult = z
  .object({
    ...personFields,
    entite: z.literal("equipe"),
    equipe: z
      .object({
        nom: z.string().min(1),
        capitaine_licence: z.string(),
        membres: z.array(
          z
            .object({
              licence_ffe: z.string(),
              nom: z.string(),
              prenom: z.string(),
              role: z.enum(["combattant", "figurant", "assistant"]),
            })
            .strict(),
        ),
      })
      .strict()
      .nullable(),
    notes: z
      .object({
        nfj: z.array(z.number().finite()),
        nfj_eliminees: z.array(z.number().finite()).length(2).nullable(),
        moyenne_nfj: nullableNumber,
        penalites_totales: z.number().finite(),
        bonification: z.number().finite(),
        nfp: nullableNumber,
        n1_moyenne: nullableNumber,
        n2_moyenne: nullableNumber,
      })
      .strict()
      .nullable(),
  })
  .strict();

export const nationalRankingExportSchema = z
  .object({
    schema_version: z.literal("1.0"),
    generateur: z
      .object({
        logiciel: z.literal("Kata-Choregraphie-SL"),
        version: z.string(),
        profil_reglement: z
          .object({ nom: z.string(), revision: z.number().int().nonnegative() })
          .strict(),
      })
      .strict(),
    competition: z
      .object({
        id_extranet_ffe: z.string(),
        discipline: z.literal("sabre-laser"),
        epreuve: z.enum(["epreuve-technique", "combat-choregraphie"]),
        mode: z.enum(["kata", "choreo"]),
        categorie_epreuve: z.string(),
        niveau: z.enum(["regional", "national"]),
        qualificative: z.boolean(),
        saison: z.string(),
        date: z.string(),
        categorie_age: z.string(),
        sexe: z.enum(["mixte", "H", "F"]),
        ligue_organisatrice: z
          .object({ code: z.string(), nom: z.string() })
          .strict(),
        lieu: z.string(),
        nb_juges: z.number().int().positive(),
        livret_source: z.string(),
      })
      .strict(),
    effectif_total: z.number().int().nonnegative(),
    resultats: z.array(z.union([kataResult, choreoResult])),
    signature: z
      .object({
        dt_referent_asl: z.string(),
        date_validation: z.string().datetime({ offset: true }),
      })
      .strict(),
  })
  .strict();

export type NationalRankingExport = z.infer<typeof nationalRankingExportSchema>;
