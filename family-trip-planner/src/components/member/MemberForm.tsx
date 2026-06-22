import { Button, Input, Text, View } from "@tarojs/components";
import { useState } from "react";
import { DEFAULT_STAMINA_RULES, createFamilyMember, validateFamilyMember } from "@/domain/memberRules";
import type { FamilyMember, StaminaRules } from "@/domain/types";
import { DietaryRulesEditor } from "./DietaryRulesEditor";
import "./member-form.scss";

interface MemberFormProps {
  ownerId: string;
  household: FamilyMember[];
  initialMember?: FamilyMember;
  onSubmit: (member: FamilyMember) => Promise<boolean>;
}

interface FormState {
  name: string;
  relationship: string;
  age: string;
  guardianRelation: string;
  staminaRules: StaminaRules;
  allergies: string[];
  dietaryRestrictions: string[];
  cuisinePreferences: string[];
  spiceLevel?: FamilyMember["spiceLevel"];
  dislikedFoods: string[];
  dislikedCuisines: string[];
}

export function MemberForm({ ownerId, household, initialMember, onSubmit }: MemberFormProps) {
  const [form, setForm] = useStateFromMember(initialMember);
  const [errors, setErrors] = useState<string[]>([]);

  const update = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));
  const updateStamina = (patch: Partial<StaminaRules>) =>
    setForm((current) => ({ ...current, staminaRules: { ...current.staminaRules, ...patch } }));

  const handleSubmit = async () => {
    const member = toFamilyMember(ownerId, form, initialMember);
    const validation = validateFamilyMember(member, household.filter((item) => item.id !== member.id).concat(member));
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    const saved = await onSubmit(member);
    if (!saved) {
      setErrors(["保存失败，请检查成员信息"]);
    }
  };

  return (
    <View className="member-form">
      <Text className="field-label">姓名</Text>
      <Input className="field-input" value={form.name} onInput={(event) => update({ name: event.detail.value })} />
      <Text className="field-label">关系</Text>
      <Input
        className="field-input"
        value={form.relationship}
        placeholder="本人、妻子、儿子、女儿"
        onInput={(event) => update({ relationship: event.detail.value })}
      />
      <Text className="field-label">年龄</Text>
      <Input
        className="field-input"
        type="number"
        value={form.age}
        onInput={(event) => update({ age: event.detail.value })}
      />
      <Text className="hint">成年人状态会根据年龄自动判断，18 岁以下需要填写监护关系。</Text>
      {Number(form.age) < 18 ? (
        <>
          <Text className="field-label">监护关系</Text>
          <Input
            className="field-input"
            value={form.guardianRelation}
            placeholder="例如：父母"
            onInput={(event) => update({ guardianRelation: event.detail.value })}
          />
        </>
      ) : null}

      <View className="form-section">
        <Text className="section-title">体力规则</Text>
        <NumberField
          label="连续活动上限（小时）"
          value={form.staminaRules.continuousHoursLimit}
          onChange={(value) => updateStamina({ continuousHoursLimit: value })}
        />
        <NumberField
          label="休息最短时长（分钟）"
          value={form.staminaRules.restMinutesMin}
          onChange={(value) => updateStamina({ restMinutesMin: value })}
        />
        <NumberField
          label="休息最长时长（分钟）"
          value={form.staminaRules.restMinutesMax}
          onChange={(value) => updateStamina({ restMinutesMax: value })}
        />
        <NumberField
          label="休息后活动上限（小时）"
          value={form.staminaRules.afterRestHoursLimit}
          onChange={(value) => updateStamina({ afterRestHoursLimit: value })}
        />
        <NumberField
          label="全天活动上限（小时）"
          value={form.staminaRules.dailyHoursLimit}
          onChange={(value) => updateStamina({ dailyHoursLimit: value })}
        />
      </View>

      <DietaryRulesEditor
        allergies={form.allergies}
        dietaryRestrictions={form.dietaryRestrictions}
        cuisinePreferences={form.cuisinePreferences}
        spiceLevel={form.spiceLevel}
        dislikedFoods={form.dislikedFoods}
        dislikedCuisines={form.dislikedCuisines}
        onChange={(value) => update(value)}
      />

      {errors.length > 0 ? (
        <View className="error-box">
          {errors.map((error) => (
            <Text key={error} className="error-text">
              {error}
            </Text>
          ))}
        </View>
      ) : null}
      <Button className="primary-button" onClick={handleSubmit}>
        保存成员
      </Button>
    </View>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <>
      <Text className="field-label">{label}</Text>
      <Input
        className="field-input"
        type="digit"
        value={String(value)}
        onInput={(event) => onChange(Number(event.detail.value))}
      />
    </>
  );
}

function useStateFromMember(member?: FamilyMember) {
  return useState<FormState>({
    name: member?.name ?? "",
    relationship: member?.relationship ?? "",
    age: String(member?.age ?? 18),
    guardianRelation: member?.guardianRelation ?? "",
    staminaRules: member?.staminaRules ?? DEFAULT_STAMINA_RULES,
    allergies: member?.allergies ?? [],
    dietaryRestrictions: member?.dietaryRestrictions ?? [],
    cuisinePreferences: member?.cuisinePreferences ?? [],
    spiceLevel: member?.spiceLevel ?? "mild",
    dislikedFoods: member?.dislikedFoods ?? [],
    dislikedCuisines: member?.dislikedCuisines ?? []
  });
}

function toFamilyMember(ownerId: string, form: FormState, existing?: FamilyMember): FamilyMember {
  const age = Number(form.age);
  const member = createFamilyMember({
    ownerId,
    name: form.name,
    relationship: form.relationship,
    age,
    isAdult: age >= 18,
    guardianRelation: form.guardianRelation,
    staminaRules: form.staminaRules,
    allergies: form.allergies,
    dietaryRestrictions: form.dietaryRestrictions,
    cuisinePreferences: form.cuisinePreferences,
    spiceLevel: form.spiceLevel,
    dislikedFoods: form.dislikedFoods,
    dislikedCuisines: form.dislikedCuisines
  });
  return existing ? { ...member, id: existing.id } : member;
}
