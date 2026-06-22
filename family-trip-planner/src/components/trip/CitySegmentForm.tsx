import { Button, Input, Text, View } from "@tarojs/components";
import { suggestAccommodationArea } from "@/domain/accommodationSuggestion";
import type { CitySegment } from "@/domain/types";
import { BudgetForm } from "./BudgetForm";
import { PlaceCandidateEditor } from "./PlaceCandidateEditor";
import { RestaurantCandidateEditor } from "./RestaurantCandidateEditor";
import "./trip-form.scss";

interface CitySegmentFormProps {
  segment: CitySegment;
  placeText: string;
  restaurantText: string;
  onChange: (segment: CitySegment) => void;
  onPlaceTextChange: (value: string) => void;
  onRestaurantTextChange: (value: string) => void;
}

export function CitySegmentForm(props: CitySegmentFormProps) {
  const update = (patch: Partial<CitySegment>) => props.onChange({ ...props.segment, ...patch });
  const accommodationSuggestion = props.segment.accommodationAreaSuggestion;
  const canSuggestAccommodation = !props.segment.hotelName && !props.segment.hotelAddress;
  const handleSuggestAccommodation = () => {
    const suggestion = suggestAccommodationArea(props.segment);
    update({
      accommodationAreaSuggestion:
        suggestion ? [suggestion.text, ...suggestion.warnings].join(" ") : "候选景点缺少坐标，暂时无法按全程通勤时间估算住宿区域；请先补充景点经纬度或手动填写酒店。"
    });
  };

  return (
    <View className="city-card">
      <Text className="section-title">城市段</Text>
      <Text className="field-label">城市</Text>
      <Input
        className="field-input"
        value={props.segment.cityName}
        placeholder="成都"
        onInput={(event) => update({ cityName: event.detail.value })}
      />
      <Text className="field-label">开始日期</Text>
      <Input
        className="field-input"
        value={props.segment.startDate}
        placeholder="2026-08-01"
        onInput={(event) => update({ startDate: event.detail.value })}
      />
      <Text className="field-label">结束日期</Text>
      <Input
        className="field-input"
        value={props.segment.endDate}
        placeholder="2026-08-04"
        onInput={(event) => update({ endDate: event.detail.value })}
      />
      <Text className="field-label">已订酒店，可留空</Text>
      <Input
        className="field-input"
        value={props.segment.hotelName ?? ""}
        placeholder="酒店名称"
        onInput={(event) => update({ hotelName: event.detail.value || undefined })}
      />
      <Input
        className="field-input"
        value={props.segment.hotelAddress ?? ""}
        placeholder="酒店地址"
        onInput={(event) => update({ hotelAddress: event.detail.value || undefined })}
      />
      {canSuggestAccommodation ? (
        <Button className="secondary-button" onClick={handleSuggestAccommodation}>
          住宿区域建议
        </Button>
      ) : null}
      {accommodationSuggestion ? <Text className="hint">{accommodationSuggestion}</Text> : null}
      <BudgetForm value={props.segment.dailyMealBudget} onChange={(dailyMealBudget) => update({ dailyMealBudget })} />
      <PlaceCandidateEditor
        citySegmentId={props.segment.id}
        value={props.placeText}
        candidates={props.segment.placeCandidates}
        onTextChange={props.onPlaceTextChange}
        onChange={(placeCandidates) => update({ placeCandidates })}
      />
      <RestaurantCandidateEditor
        citySegmentId={props.segment.id}
        value={props.restaurantText}
        candidates={props.segment.restaurantCandidates}
        onTextChange={props.onRestaurantTextChange}
        onChange={(restaurantCandidates) => update({ restaurantCandidates })}
      />
    </View>
  );
}
