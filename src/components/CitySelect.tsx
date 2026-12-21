import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TR_CITIES } from "@/lib/tr-cities";

/** İl seçimi; listede olmayan eski bir değer kaybolmasın diye seçenek olarak korunur. */
export function CitySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const options = value && !TR_CITIES.includes(value) ? [value, ...TR_CITIES] : TR_CITIES;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="İl"><SelectValue placeholder="İl seçin" /></SelectTrigger>
      <SelectContent className="max-h-72">{options.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
    </Select>
  );
}
