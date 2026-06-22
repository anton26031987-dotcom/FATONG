import { Button, Input, Text, View } from "@tarojs/components";
import type { FamilyMember } from "@/domain/types";
import "./member-form.scss";

type SpiceLevel = NonNullable<FamilyMember["spiceLevel"]>;

interface DietaryValue {
  allergies: string[];
  dietaryRestrictions: string[];
  cuisinePreferences: string[];
  spiceLevel?: FamilyMember["spiceLevel"];
  dislikedFoods: string[];
  dislikedCuisines: string[];
}

interface DietaryRulesEditorProps extends DietaryValue {
  onChange: (value: DietaryValue) => void;
}

const SPICE_OPTIONS: Array<{ value: SpiceLevel; label: string }> = [
  { value: "none", label: "不辣" },
  { value: "mild", label: "微辣" },
  { value: "medium", label: "中辣" },
  { value: "hot", label: "重辣" }
];

export function DietaryRulesEditor(props: DietaryRulesEditorProps) {
  const update = (patch: Partial<DietaryValue>) => {
    props.onChange({
      allergies: props.allergies,
      dietaryRestrictions: props.dietaryRestrictions,
      cuisinePreferences: props.cuisinePreferences,
      spiceLevel: props.spiceLevel,
      dislikedFoods: props.dislikedFoods,
      dislikedCuisines: props.dislikedCuisines,
      ...patch
    });
  };

  return (
    <View className="form-section">
      <Text className="section-title">餐饮硬约束</Text>
      <Text className="field-label">过敏，逗号分隔</Text>
      <Input className="field-input" value={props.allergies.join(",")} onInput={(event) => update({ allergies: splitList(event.detail.value) })} />
      <Text className="field-label">饮食禁忌，逗号分隔</Text>
      <Input
        className="field-input"
        value={props.dietaryRestrictions.join(",")}
        onInput={(event) => update({ dietaryRestrictions: splitList(event.detail.value) })}
      />
      <Text className="field-label">偏好菜系，逗号分隔</Text>
      <Input
        className="field-input"
        value={props.cuisinePreferences.join(",")}
        onInput={(event) => update({ cuisinePreferences: splitList(event.detail.value) })}
      />
      <Text className="field-label">辣度</Text>
      <View className="chip-row">
        {SPICE_OPTIONS.map((option) => (
          <Button
            key={option.value}
            className={props.spiceLevel === option.value ? "chip active" : "chip"}
            onClick={() => update({ spiceLevel: option.value })}
          >
            {option.label}
          </Button>
        ))}
      </View>
      <Text className="field-label">不喜欢食物，逗号分隔</Text>
      <Input
        className="field-input"
        value={props.dislikedFoods.join(",")}
        onInput={(event) => update({ dislikedFoods: splitList(event.detail.value) })}
      />
      <Text className="field-label">不喜欢菜系，逗号分隔</Text>
      <Input
        className="field-input"
        value={props.dislikedCuisines.join(",")}
        onInput={(event) => update({ dislikedCuisines: splitList(event.detail.value) })}
      />
    </View>
  );
}

function splitList(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
