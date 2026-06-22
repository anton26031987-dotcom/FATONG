import { Button, Input, Text, View } from "@tarojs/components";
import type { TransportSegment } from "@/domain/types";
import { createTransportSegmentFromForm } from "./trip-form-utils";
import "./trip-form.scss";

interface TransportFormProps {
  segmentId: string;
  title: string;
  form: {
    type: TransportSegment["type"];
    from: string;
    to: string;
    departureAt: string;
    arrivalAt: string;
  };
  onChange: (form: TransportFormProps["form"], segment: TransportSegment) => void;
}

const TYPES: Array<{ value: TransportSegment["type"]; label: string }> = [
  { value: "flight", label: "飞机" },
  { value: "highSpeedRail", label: "高铁" },
  { value: "other", label: "其他" }
];

export function TransportForm({ segmentId, title, form, onChange }: TransportFormProps) {
  const update = (patch: Partial<TransportFormProps["form"]>) => {
    const next = { ...form, ...patch };
    onChange(next, createTransportSegmentFromForm({ id: segmentId, tripId: "draft", ...next }));
  };

  return (
    <View className="form-section">
      <Text className="section-title">{title}</Text>
      <View className="chip-row">
        {TYPES.map((type) => (
          <Button
            key={type.value}
            className={form.type === type.value ? "chip active" : "chip"}
            onClick={() => update({ type: type.value })}
          >
            {type.label}
          </Button>
        ))}
      </View>
      <Text className="field-label">出发地</Text>
      <Input className="field-input" value={form.from} onInput={(event) => update({ from: event.detail.value })} />
      <Text className="field-label">到达地</Text>
      <Input className="field-input" value={form.to} onInput={(event) => update({ to: event.detail.value })} />
      <Text className="field-label">出发时间</Text>
      <Input
        className="field-input"
        value={form.departureAt}
        placeholder="2026-08-01T08:00:00+08:00"
        onInput={(event) => update({ departureAt: event.detail.value })}
      />
      <Text className="field-label">到达时间</Text>
      <Input
        className="field-input"
        value={form.arrivalAt}
        placeholder="2026-08-01T11:00:00+08:00"
        onInput={(event) => update({ arrivalAt: event.detail.value })}
      />
    </View>
  );
}
