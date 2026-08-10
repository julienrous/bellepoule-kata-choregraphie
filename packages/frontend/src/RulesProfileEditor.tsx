import type { CriterionDef, RulesProfile } from "@kcsl/shared";

interface RulesProfileEditorProps {
  disabled: boolean;
  profile: RulesProfile;
  onChange: (profile: RulesProfile) => void;
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function numberValue(value: string, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullableNumber(value: string): number | null {
  return value.trim() === "" ? null : numberValue(value);
}

function NumberField({
  disabled,
  label,
  min,
  nullable = false,
  onChange,
  step = "any",
  value,
}: {
  disabled: boolean;
  label: string;
  min?: number;
  nullable?: boolean;
  onChange: (value: number | null) => void;
  step?: number | "any";
  value: number | null;
}): React.JSX.Element {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        disabled={disabled}
        min={min}
        onChange={(event) =>
          onChange(
            nullable
              ? nullableNumber(event.target.value)
              : numberValue(event.target.value),
          )
        }
        placeholder={nullable ? "Non défini" : undefined}
        step={step}
        type="number"
        value={value ?? ""}
      />
    </label>
  );
}

function CriterionEditor({
  criterion,
  disabled,
  onChange,
  onDelete,
}: {
  criterion: CriterionDef;
  disabled: boolean;
  onChange: (criterion: CriterionDef) => void;
  onDelete: () => void;
}): React.JSX.Element {
  return (
    <article className="rule-card">
      <div className="form-grid">
        <label className="field">
          <span>Nom du critère</span>
          <input
            disabled={disabled}
            value={criterion.label}
            onChange={(event) =>
              onChange({ ...criterion, label: event.target.value })
            }
          />
        </label>
        <NumberField
          disabled={disabled}
          label="Maximum"
          min={0}
          value={criterion.max}
          onChange={(value) =>
            onChange({ ...criterion, max: value ?? criterion.max })
          }
        />
        <label className="field">
          <span>Mode de saisie</span>
          <select
            disabled={disabled}
            value={criterion.input.kind}
            onChange={(event) => {
              const kind = event.target.value;
              if (kind === "integer")
                onChange({ ...criterion, input: { kind, min: 0 } });
              else if (kind === "step")
                onChange({
                  ...criterion,
                  input: { kind, min: 0, stepValue: 0.25 },
                });
              else
                onChange({
                  ...criterion,
                  input: {
                    kind: "levels",
                    levels: [
                      { label: "Faible", value: criterion.max / 3 },
                      { label: "Correct", value: (criterion.max * 2) / 3 },
                      { label: "Bon", value: criterion.max },
                    ],
                  },
                });
            }}
          >
            <option value="integer">Entier</option>
            <option value="step">Pas régulier</option>
            <option value="levels">Niveaux nommés</option>
          </select>
        </label>
        {criterion.input.kind !== "levels" && (
          <NumberField
            disabled={disabled}
            label="Minimum"
            min={0}
            value={criterion.input.min}
            onChange={(value) => {
              if (criterion.input.kind === "levels") return;
              onChange({
                ...criterion,
                input: { ...criterion.input, min: value ?? 0 },
              });
            }}
          />
        )}
        {criterion.input.kind === "step" && (
          <NumberField
            disabled={disabled}
            label="Pas"
            min={0}
            value={criterion.input.stepValue}
            onChange={(value) => {
              if (criterion.input.kind !== "step") return;
              onChange({
                ...criterion,
                input: { ...criterion.input, stepValue: value ?? 0.25 },
              });
            }}
          />
        )}
      </div>
      {criterion.input.kind === "levels" && (
        <div className="editable-table">
          <h5>Niveaux et points</h5>
          {criterion.input.levels.map((level, index) => (
            <div className="inline-rule-row" key={`${criterion.id}-${index}`}>
              <input
                aria-label={`Nom du niveau ${index + 1}`}
                disabled={disabled}
                value={level.label}
                onChange={(event) => {
                  if (criterion.input.kind !== "levels") return;
                  const levels = [...criterion.input.levels];
                  levels[index] = { ...level, label: event.target.value };
                  onChange({ ...criterion, input: { kind: "levels", levels } });
                }}
              />
              <input
                aria-label={`Points du niveau ${index + 1}`}
                disabled={disabled}
                step="any"
                type="number"
                value={level.value}
                onChange={(event) => {
                  if (criterion.input.kind !== "levels") return;
                  const levels = [...criterion.input.levels];
                  levels[index] = {
                    ...level,
                    value: numberValue(event.target.value),
                  };
                  onChange({ ...criterion, input: { kind: "levels", levels } });
                }}
              />
              <button
                className="button button--ghost"
                disabled={
                  disabled ||
                  criterion.input.kind !== "levels" ||
                  criterion.input.levels.length === 1
                }
                onClick={() => {
                  if (criterion.input.kind !== "levels") return;
                  onChange({
                    ...criterion,
                    input: {
                      kind: "levels",
                      levels: criterion.input.levels.filter(
                        (_, levelIndex) => levelIndex !== index,
                      ),
                    },
                  });
                }}
                type="button"
              >
                Retirer
              </button>
            </div>
          ))}
          <button
            className="button button--secondary"
            disabled={disabled}
            onClick={() => {
              if (criterion.input.kind !== "levels") return;
              onChange({
                ...criterion,
                input: {
                  kind: "levels",
                  levels: [
                    ...criterion.input.levels,
                    { label: "Nouveau niveau", value: criterion.max },
                  ],
                },
              });
            }}
            type="button"
          >
            Ajouter un niveau
          </button>
        </div>
      )}
      <button
        className="button button--ghost"
        disabled={disabled}
        onClick={onDelete}
        type="button"
      >
        Supprimer ce critère
      </button>
    </article>
  );
}

export function RulesProfileEditor({
  disabled,
  onChange,
  profile,
}: RulesProfileEditorProps): React.JSX.Element {
  function edit(mutator: (draft: RulesProfile) => void): void {
    const draft = structuredClone(profile);
    mutator(draft);
    onChange(draft);
  }

  return (
    <div className="rules-profile-editor">
      <details open>
        <summary>Identité du règlement</summary>
        <div className="form-grid">
          <label className="field">
            <span>Nom</span>
            <input
              disabled={disabled}
              value={profile.name}
              onChange={(event) =>
                edit((draft) => {
                  draft.name = event.target.value;
                })
              }
            />
          </label>
          <label className="field">
            <span>Saison</span>
            <input
              disabled={disabled}
              value={profile.season}
              onChange={(event) =>
                edit((draft) => {
                  draft.season = event.target.value;
                })
              }
            />
          </label>
          <label className="field">
            <span>Source du règlement</span>
            <input
              disabled={disabled}
              value={profile.sourceRegulation}
              onChange={(event) =>
                edit((draft) => {
                  draft.sourceRegulation = event.target.value;
                })
              }
            />
          </label>
        </div>
      </details>

      <details open>
        <summary>Catégories, effectifs et chronométrage</summary>
        {profile.categories.map((category, categoryIndex) => (
          <article className="rule-card" key={category.id}>
            <h4>{category.label}</h4>
            <div className="form-grid">
              <label className="field">
                <span>Nom de la catégorie</span>
                <input
                  disabled={disabled}
                  value={category.label}
                  onChange={(event) =>
                    edit((draft) => {
                      draft.categories[categoryIndex]!.label =
                        event.target.value;
                    })
                  }
                />
              </label>
              {category.entity.kind === "team" && (
                <>
                  <NumberField
                    disabled={disabled}
                    label="Combattants minimum"
                    min={1}
                    value={category.entity.minCompetitors}
                    onChange={(value) =>
                      edit((draft) => {
                        const entity = draft.categories[categoryIndex]!.entity;
                        if (entity.kind === "team")
                          entity.minCompetitors = value ?? 1;
                      })
                    }
                  />
                  <NumberField
                    disabled={disabled}
                    label="Combattants maximum"
                    min={1}
                    value={category.entity.maxCompetitors}
                    onChange={(value) =>
                      edit((draft) => {
                        const entity = draft.categories[categoryIndex]!.entity;
                        if (entity.kind === "team")
                          entity.maxCompetitors = value ?? 1;
                      })
                    }
                  />
                </>
              )}
            </div>
            {category.timing.map((timing, timingIndex) => (
              <div className="rule-subsection" key={timing.runId}>
                <h5>{timing.label}</h5>
                <div className="form-grid">
                  <NumberField
                    disabled={disabled}
                    label="Durée minimum (s)"
                    min={0}
                    nullable
                    value={timing.minSeconds}
                    onChange={(value) =>
                      edit((draft) => {
                        draft.categories[categoryIndex]!.timing[
                          timingIndex
                        ]!.minSeconds = value;
                      })
                    }
                  />
                  <NumberField
                    disabled={disabled}
                    label="Durée maximum (s)"
                    min={0}
                    nullable
                    value={timing.maxSeconds}
                    onChange={(value) =>
                      edit((draft) => {
                        draft.categories[categoryIndex]!.timing[
                          timingIndex
                        ]!.maxSeconds = value;
                      })
                    }
                  />
                  <NumberField
                    disabled={disabled}
                    label="Créneau total (s)"
                    min={0}
                    nullable
                    value={timing.slotSeconds}
                    onChange={(value) =>
                      edit((draft) => {
                        draft.categories[categoryIndex]!.timing[
                          timingIndex
                        ]!.slotSeconds = value;
                      })
                    }
                  />
                </div>
                <label className="check-field">
                  <input
                    checked={timing.opposition !== null}
                    disabled={disabled}
                    onChange={(event) =>
                      edit((draft) => {
                        draft.categories[categoryIndex]!.timing[
                          timingIndex
                        ]!.opposition = event.target.checked
                          ? {
                              minPercentOfPerformance: 50,
                              countedFromCombatants: 2,
                              graceSeconds: 5,
                            }
                          : null;
                      })
                    }
                    type="checkbox"
                  />{" "}
                  Exiger un temps d’opposition
                </label>
                {timing.opposition && (
                  <div className="form-grid">
                    <NumberField
                      disabled={disabled}
                      label="Opposition minimum (%)"
                      min={0}
                      value={timing.opposition.minPercentOfPerformance}
                      onChange={(value) =>
                        edit((draft) => {
                          const opposition =
                            draft.categories[categoryIndex]!.timing[
                              timingIndex
                            ]!.opposition;
                          if (opposition)
                            opposition.minPercentOfPerformance = value ?? 0;
                        })
                      }
                    />
                    <NumberField
                      disabled={disabled}
                      label="Combattants comptés"
                      min={1}
                      value={timing.opposition.countedFromCombatants}
                      onChange={(value) =>
                        edit((draft) => {
                          const opposition =
                            draft.categories[categoryIndex]!.timing[
                              timingIndex
                            ]!.opposition;
                          if (opposition)
                            opposition.countedFromCombatants = value ?? 1;
                        })
                      }
                    />
                    <NumberField
                      disabled={disabled}
                      label="Tolérance (s)"
                      min={0}
                      value={timing.opposition.graceSeconds}
                      onChange={(value) =>
                        edit((draft) => {
                          const opposition =
                            draft.categories[categoryIndex]!.timing[
                              timingIndex
                            ]!.opposition;
                          if (opposition) opposition.graceSeconds = value ?? 0;
                        })
                      }
                    />
                  </div>
                )}
              </div>
            ))}
          </article>
        ))}
      </details>

      <details open>
        <summary>Unités notées</summary>
        {profile.units.kind === "fixedCells" ? (
          <>
            <div className="form-grid">
              <label className="field">
                <span>Répartition des points entre cellules</span>
                <select
                  disabled={disabled}
                  value={profile.units.cellValuePolicy.kind}
                  onChange={(event) =>
                    edit((draft) => {
                      if (draft.units.kind !== "fixedCells") return;
                      const explicit = event.target.value === "explicit";
                      draft.units.cellValuePolicy = explicit
                        ? { kind: "explicit" }
                        : { kind: "equalShare", totalPoints: 75 };
                      draft.units.cells.forEach((cell) => {
                        cell.value = explicit ? (cell.value ?? 12.5) : null;
                      });
                    })
                  }
                >
                  <option value="equalShare">Parts égales</option>
                  <option value="explicit">Valeur par cellule</option>
                </select>
              </label>
              {profile.units.cellValuePolicy.kind === "equalShare" && (
                <NumberField
                  disabled={disabled}
                  label="Total des cellules"
                  min={0}
                  value={profile.units.cellValuePolicy.totalPoints}
                  onChange={(value) =>
                    edit((draft) => {
                      if (
                        draft.units.kind === "fixedCells" &&
                        draft.units.cellValuePolicy.kind === "equalShare"
                      )
                        draft.units.cellValuePolicy.totalPoints = value ?? 0;
                    })
                  }
                />
              )}
            </div>
            <div className="editable-table">
              <h4>Cellules, passes et points</h4>
              {profile.units.cells.map((cell, cellIndex) => (
                <div className="inline-rule-row rule-cell-row" key={cell.id}>
                  <input
                    aria-label={`Nom de la cellule ${cellIndex + 1}`}
                    disabled={disabled}
                    value={cell.label}
                    onChange={(event) =>
                      edit((draft) => {
                        if (draft.units.kind === "fixedCells")
                          draft.units.cells[cellIndex]!.label =
                            event.target.value;
                      })
                    }
                  />
                  <input
                    aria-label={`Forme de la cellule ${cellIndex + 1}`}
                    disabled={disabled}
                    value={cell.form}
                    onChange={(event) =>
                      edit((draft) => {
                        if (draft.units.kind === "fixedCells")
                          draft.units.cells[cellIndex]!.form =
                            event.target.value;
                      })
                    }
                  />
                  <input
                    aria-label={`Nombre de passes de la cellule ${cellIndex + 1}`}
                    disabled={disabled}
                    min="1"
                    type="number"
                    value={cell.passCount}
                    onChange={(event) =>
                      edit((draft) => {
                        if (draft.units.kind === "fixedCells")
                          draft.units.cells[cellIndex]!.passCount = numberValue(
                            event.target.value,
                            1,
                          );
                      })
                    }
                  />
                  {profile.units.kind === "fixedCells" &&
                    profile.units.cellValuePolicy.kind === "explicit" && (
                      <input
                        aria-label={`Points de la cellule ${cellIndex + 1}`}
                        disabled={disabled}
                        min="0"
                        step="any"
                        type="number"
                        value={cell.value ?? ""}
                        onChange={(event) =>
                          edit((draft) => {
                            if (draft.units.kind === "fixedCells")
                              draft.units.cells[cellIndex]!.value =
                                nullableNumber(event.target.value);
                          })
                        }
                      />
                    )}
                  <button
                    className="button button--ghost"
                    disabled={
                      disabled ||
                      profile.units.kind !== "fixedCells" ||
                      profile.units.cells.length === 1
                    }
                    onClick={() =>
                      edit((draft) => {
                        if (draft.units.kind === "fixedCells")
                          draft.units.cells.splice(cellIndex, 1);
                      })
                    }
                    type="button"
                  >
                    Retirer
                  </button>
                </div>
              ))}
              <button
                className="button button--secondary"
                disabled={disabled}
                onClick={() =>
                  edit((draft) => {
                    if (draft.units.kind !== "fixedCells") return;
                    const explicit =
                      draft.units.cellValuePolicy.kind === "explicit";
                    draft.units.cells.push({
                      id: id("cell"),
                      label: `Cellule ${draft.units.cells.length + 1}`,
                      form: `F${draft.units.cells.length + 1}`,
                      passCount: 6,
                      value: explicit ? 10 : null,
                    });
                  })
                }
                type="button"
              >
                Ajouter une cellule
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="form-grid">
              <NumberField
                disabled={disabled}
                label="Phrases minimum"
                min={1}
                nullable
                value={profile.units.minPhrases}
                onChange={(value) =>
                  edit((draft) => {
                    if (draft.units.kind === "declaredPhrases")
                      draft.units.minPhrases = value;
                  })
                }
              />
              <NumberField
                disabled={disabled}
                label="Phrases maximum"
                min={1}
                nullable
                value={profile.units.maxPhrases}
                onChange={(value) =>
                  edit((draft) => {
                    if (draft.units.kind === "declaredPhrases")
                      draft.units.maxPhrases = value;
                  })
                }
              />
              <label className="field">
                <span>Phrase non réalisée</span>
                <select
                  disabled={disabled}
                  value={profile.units.missedUnitPolicy}
                  onChange={(event) =>
                    edit((draft) => {
                      if (draft.units.kind === "declaredPhrases")
                        draft.units.missedUnitPolicy = event.target.value as
                          "scoreZero" | "excludeFromMean";
                    })
                  }
                >
                  <option value="scoreZero">Notée zéro</option>
                  <option value="excludeFromMean">Retirée de la moyenne</option>
                </select>
              </label>
            </div>
            <div className="editable-table">
              <h4>Classes de phrases</h4>
              {profile.units.classes.map((phraseClass, classIndex) => (
                <div className="inline-rule-row" key={phraseClass.id}>
                  <input
                    aria-label={`Nom de la classe ${classIndex + 1}`}
                    disabled={disabled}
                    value={phraseClass.label}
                    onChange={(event) =>
                      edit((draft) => {
                        if (draft.units.kind === "declaredPhrases")
                          draft.units.classes[classIndex]!.label =
                            event.target.value;
                      })
                    }
                  />
                  <input
                    aria-label={`Coefficient de la classe ${classIndex + 1}`}
                    disabled={disabled}
                    min="0"
                    step="any"
                    type="number"
                    value={phraseClass.weight}
                    onChange={(event) =>
                      edit((draft) => {
                        if (draft.units.kind === "declaredPhrases")
                          draft.units.classes[classIndex]!.weight = numberValue(
                            event.target.value,
                          );
                      })
                    }
                  />
                  <button
                    className="button button--ghost"
                    disabled={
                      disabled ||
                      profile.units.kind !== "declaredPhrases" ||
                      profile.units.classes.length === 1
                    }
                    onClick={() =>
                      edit((draft) => {
                        if (draft.units.kind === "declaredPhrases")
                          draft.units.classes.splice(classIndex, 1);
                      })
                    }
                    type="button"
                  >
                    Retirer
                  </button>
                </div>
              ))}
              <button
                className="button button--secondary"
                disabled={disabled}
                onClick={() =>
                  edit((draft) => {
                    if (draft.units.kind === "declaredPhrases")
                      draft.units.classes.push({
                        id: id("class"),
                        label: "Nouvelle classe",
                        weight: 1,
                      });
                  })
                }
                type="button"
              >
                Ajouter une classe
              </button>
            </div>
          </>
        )}
      </details>

      <details open>
        <summary>Critères et barèmes</summary>
        {profile.components.map((component, componentIndex) => (
          <article className="rule-card" key={component.id}>
            <h4>{component.label}</h4>
            <div className="form-grid">
              <label className="field">
                <span>Nom de la composante</span>
                <input
                  disabled={disabled}
                  value={component.label}
                  onChange={(event) =>
                    edit((draft) => {
                      draft.components[componentIndex]!.label =
                        event.target.value;
                    })
                  }
                />
              </label>
              <NumberField
                disabled={disabled}
                label="Poids / maximum"
                min={0}
                value={component.weight}
                onChange={(value) =>
                  edit((draft) => {
                    draft.components[componentIndex]!.weight = value ?? 0;
                  })
                }
              />
              {component.kind === "additiveGrid" && (
                <label className="field">
                  <span>Normalisation</span>
                  <select
                    disabled={disabled}
                    value={component.normalization}
                    onChange={(event) =>
                      edit((draft) => {
                        const target = draft.components[componentIndex];
                        if (target?.kind === "additiveGrid")
                          target.normalization = event.target.value as
                            "scaleToWeight" | "none";
                      })
                    }
                  >
                    <option value="scaleToWeight">Ramener au poids</option>
                    <option value="none">Somme brute</option>
                  </select>
                </label>
              )}
              {component.kind === "subtractive" && (
                <NumberField
                  disabled={disabled}
                  label="Répétitions max par passe (vide = illimité)"
                  min={1}
                  nullable
                  value={component.maxOccurrencesPerPassPerCriterion}
                  onChange={(value) =>
                    edit((draft) => {
                      const target = draft.components[componentIndex];
                      if (target?.kind === "subtractive")
                        target.maxOccurrencesPerPassPerCriterion = value;
                    })
                  }
                />
              )}
            </div>
            {component.kind === "subtractive" ? (
              <div className="editable-table">
                <h5>Retraits techniques</h5>
                {component.deductions.map((deduction, deductionIndex) => (
                  <div className="inline-rule-row" key={deduction.id}>
                    <input
                      aria-label={`Nom du retrait ${deductionIndex + 1}`}
                      disabled={disabled}
                      value={deduction.label}
                      onChange={(event) =>
                        edit((draft) => {
                          const target = draft.components[componentIndex];
                          if (target?.kind === "subtractive")
                            target.deductions[deductionIndex]!.label =
                              event.target.value;
                        })
                      }
                    />
                    <input
                      aria-label={`Valeur du retrait ${deductionIndex + 1}`}
                      disabled={disabled}
                      max="0"
                      step="any"
                      type="number"
                      value={deduction.value}
                      onChange={(event) =>
                        edit((draft) => {
                          const target = draft.components[componentIndex];
                          if (target?.kind === "subtractive")
                            target.deductions[deductionIndex]!.value =
                              numberValue(event.target.value);
                        })
                      }
                    />
                    <button
                      className="button button--ghost"
                      disabled={disabled || component.deductions.length === 1}
                      onClick={() =>
                        edit((draft) => {
                          const target = draft.components[componentIndex];
                          if (target?.kind === "subtractive")
                            target.deductions.splice(deductionIndex, 1);
                        })
                      }
                      type="button"
                    >
                      Retirer
                    </button>
                  </div>
                ))}
                <button
                  className="button button--secondary"
                  disabled={disabled}
                  onClick={() =>
                    edit((draft) => {
                      const target = draft.components[componentIndex];
                      if (target?.kind === "subtractive")
                        target.deductions.push({
                          id: id("deduction"),
                          label: "Nouveau retrait",
                          value: -0.5,
                          rank: target.deductions.length + 1,
                        });
                    })
                  }
                  type="button"
                >
                  Ajouter un retrait
                </button>
              </div>
            ) : (
              <div className="rule-criteria">
                {component.criteria.map((criterion, criterionIndex) => (
                  <CriterionEditor
                    criterion={criterion}
                    disabled={disabled}
                    key={criterion.id}
                    onChange={(value) =>
                      edit((draft) => {
                        const target = draft.components[componentIndex];
                        if (target && target.kind !== "subtractive")
                          target.criteria[criterionIndex] = value;
                      })
                    }
                    onDelete={() =>
                      edit((draft) => {
                        const target = draft.components[componentIndex];
                        if (
                          target &&
                          target.kind !== "subtractive" &&
                          target.criteria.length > 1
                        )
                          target.criteria.splice(criterionIndex, 1);
                      })
                    }
                  />
                ))}
                <button
                  className="button button--secondary"
                  disabled={disabled}
                  onClick={() =>
                    edit((draft) => {
                      const target = draft.components[componentIndex];
                      if (target && target.kind !== "subtractive")
                        target.criteria.push({
                          id: id("criterion"),
                          label: "Nouveau critère",
                          max: 1,
                          input: { kind: "step", min: 0, stepValue: 0.25 },
                        });
                    })
                  }
                  type="button"
                >
                  Ajouter un critère
                </button>
              </div>
            )}
          </article>
        ))}
      </details>

      <details>
        <summary>Jury et calcul final</summary>
        <div className="form-grid">
          <NumberField
            disabled={disabled}
            label="Jury régional minimum"
            min={1}
            value={profile.judging.jurySize.regional.min}
            onChange={(value) =>
              edit((draft) => {
                draft.judging.jurySize.regional.min = value ?? 1;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Jury régional maximum"
            min={1}
            value={profile.judging.jurySize.regional.max}
            onChange={(value) =>
              edit((draft) => {
                draft.judging.jurySize.regional.max = value ?? 1;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Jury national minimum"
            min={1}
            value={profile.judging.jurySize.national.min}
            onChange={(value) =>
              edit((draft) => {
                draft.judging.jurySize.national.min = value ?? 1;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Jury national maximum"
            min={1}
            value={profile.judging.jurySize.national.max}
            onChange={(value) =>
              edit((draft) => {
                draft.judging.jurySize.national.max = value ?? 1;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Minimum pour moyenne tronquée"
            min={3}
            value={profile.judging.trimmedMeanMinJury}
            onChange={(value) =>
              edit((draft) => {
                draft.judging.trimmedMeanMinJury = value ?? 3;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Échelle combinée"
            min={0}
            value={profile.combination.combinedScaleMax}
            onChange={(value) =>
              edit((draft) => {
                draft.combination.combinedScaleMax = value ?? 0;
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Diviseur final (vide = aucun)"
            min={0}
            nullable
            value={profile.combination.finalScale?.divideBy ?? null}
            onChange={(value) =>
              edit((draft) => {
                draft.combination.finalScale =
                  value === null ? null : { divideBy: value };
              })
            }
          />
          <NumberField
            disabled={disabled}
            label="Décimales affichées"
            min={0}
            value={profile.rounding.displayDecimals}
            onChange={(value) =>
              edit((draft) => {
                draft.rounding.displayDecimals = value ?? 0;
              })
            }
          />
        </div>
        <div className="check-list">
          <label className="check-field">
            <input
              checked={profile.combination.combinedFloorZero}
              disabled={disabled}
              onChange={(event) =>
                edit((draft) => {
                  draft.combination.combinedFloorZero = event.target.checked;
                })
              }
              type="checkbox"
            />{" "}
            Plancher zéro avant conversion
          </label>
          <label className="check-field">
            <input
              checked={profile.combination.finalFloorZero}
              disabled={disabled}
              onChange={(event) =>
                edit((draft) => {
                  draft.combination.finalFloorZero = event.target.checked;
                })
              }
              type="checkbox"
            />{" "}
            Plancher zéro sur la note finale
          </label>
        </div>
      </details>

      <details>
        <summary>Pénalités, formules et bonus</summary>
        {[...profile.fixedPenalties, ...profile.bonuses].map((item) => {
          const isBonus = "color" in item;
          const list = isBonus ? profile.bonuses : profile.fixedPenalties;
          const itemIndex = list.findIndex(
            (candidate) => candidate.id === item.id,
          );
          return (
            <article className="rule-card" key={item.id}>
              <h4>{item.label}</h4>
              <div className="form-grid">
                <NumberField
                  disabled={disabled}
                  label="Valeur en points"
                  value={item.value}
                  onChange={(value) =>
                    edit((draft) => {
                      const target = isBonus
                        ? draft.bonuses[itemIndex]
                        : draft.fixedPenalties[itemIndex];
                      if (target) target.value = value ?? 0;
                    })
                  }
                />
                <NumberField
                  disabled={disabled}
                  label={
                    isBonus
                      ? "Nombre maximum"
                      : "Nombre maximum (vide = illimité)"
                  }
                  min={1}
                  nullable={!isBonus}
                  value={item.maxOccurrences}
                  onChange={(value) =>
                    edit((draft) => {
                      const target = isBonus
                        ? draft.bonuses[itemIndex]
                        : draft.fixedPenalties[itemIndex];
                      if (target)
                        target.maxOccurrences = isBonus ? (value ?? 1) : value;
                    })
                  }
                />
              </div>
            </article>
          );
        })}
        {profile.formulaPenalties.map((formula, formulaIndex) => (
          <article className="rule-card" key={formula.id}>
            <h4>{formula.label}</h4>
            <div className="form-grid">
              <NumberField
                disabled={disabled}
                label="Points par unité"
                value={formula.pointsPerUnit}
                onChange={(value) =>
                  edit((draft) => {
                    draft.formulaPenalties[formulaIndex]!.pointsPerUnit =
                      value ?? -1;
                  })
                }
              />
              {formula.unit.kind === "startedSlice" && (
                <NumberField
                  disabled={disabled}
                  label="Durée d’une tranche entamée (s)"
                  min={0}
                  value={formula.unit.sliceSeconds}
                  onChange={(value) =>
                    edit((draft) => {
                      const unit = draft.formulaPenalties[formulaIndex]!.unit;
                      if (unit.kind === "startedSlice")
                        unit.sliceSeconds = value ?? 1;
                    })
                  }
                />
              )}
            </div>
          </article>
        ))}
      </details>

      <details>
        <summary>Votes et départage</summary>
        <label className="check-field">
          <input
            checked={profile.vote.presidentVotes}
            disabled={disabled}
            onChange={(event) =>
              edit((draft) => {
                draft.vote.presidentVotes = event.target.checked;
              })
            }
            type="checkbox"
          />{" "}
          Le président participe aux votes
        </label>
        <div className="editable-table">
          <h4>Ordre des critères de départage</h4>
          {profile.tieBreak.map((criterion, index) => (
            <div className="inline-rule-row" key={`${criterion.kind}-${index}`}>
              <span>{criterion.kind}</span>
              <button
                className="button button--ghost"
                disabled={disabled || index === 0}
                onClick={() =>
                  edit((draft) => {
                    const [moved] = draft.tieBreak.splice(index, 1);
                    if (moved) draft.tieBreak.splice(index - 1, 0, moved);
                  })
                }
                type="button"
              >
                Monter
              </button>
              <button
                className="button button--ghost"
                disabled={disabled || index === profile.tieBreak.length - 1}
                onClick={() =>
                  edit((draft) => {
                    const [moved] = draft.tieBreak.splice(index, 1);
                    if (moved) draft.tieBreak.splice(index + 1, 0, moved);
                  })
                }
                type="button"
              >
                Descendre
              </button>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
