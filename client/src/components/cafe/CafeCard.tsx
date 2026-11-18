import * as React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { CafeImage } from "./CafeImage";
import { CafeRating } from "./CafeRating";
import { CafeLocation } from "./CafeLocation";
import { CafePrice } from "./CafePrice";
import { CafeAmenities } from "./CafeAmenities";
import { CafePaymentModes } from "./CafePaymentModes";
import { Cafe } from "@/types";
import { FavoriteButton } from "./FavoriteButton";
import { Sparkles, FolderPlus } from "lucide-react";
import { CollectionPicker } from "../collections/CollectionPicker";
import { useAuth } from "@/contexts/AuthContext";

import { useI18n } from "@/i18n";

interface CafeCardProps {
  cafe: Cafe;
  className?: string;
  isFeatured?: boolean;
}

export const CafeCard: React.FC<CafeCardProps> = ({ cafe, className, isFeatured = false }) => {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const [isPickerOpen, setIsPickerOpen] = React.useState(false);

  return (
    <Card 
      variant="interactive" 
      className={cn("group flex flex-col h-full bg-white", className)}
    >
      <div className="relative overflow-hidden">
        <Link to={`/cafes/${cafe.slug}`} aria-label={`${t("common.viewDetails")} for ${cafe.name}`}>
          <CafeImage 
            src={cafe.photos?.find(p => p.isCover)?.url} 
            alt={cafe.name}
            aspectRatio="video"
            className="group-hover:scale-105 transition-transform duration-500"
          />
        </Link>
        
        {/* Badges Overlay */}
        <div className="absolute top-3 left-3 flex flex-col gap-2">
          {cafe.featured && (
            <Badge variant="accent" className="shadow-sm uppercase tracking-wider px-2 py-0.5">
              {t("cafe.featured")}
            </Badge>
          )}
          {cafe.trending && (
            <Badge variant="green" className="shadow-sm uppercase tracking-wider px-2 py-0.5">
              {t("cafe.trending")}
            </Badge>
          )}
        </div>

        {/* Favorite Button Overlay */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
          <FavoriteButton 
            cafeId={cafe.id} 
            cafeName={cafe.name} 
            initialIsFavorite={cafe.isFavorite}
            size="sm"
          />
          {isAuthenticated && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsPickerOpen(true);
              }}
              className="p-2 bg-white/90 backdrop-blur-sm text-brand-charcoal hover:text-brand-coffee rounded-full shadow-sm transition-all hover:scale-110 active:scale-95"
              title="Save to Collection"
            >
              <FolderPlus size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col flex-grow">
        <div className="flex justify-between items-start mb-1">
          <Link to={`/cafes/${cafe.slug}`} className="hover:text-brand-coffee transition-colors flex-grow">
            <h3 className="font-serif font-bold text-lg text-brand-charcoal leading-tight">
              {cafe.name}
            </h3>
          </Link>
          <CafeRating 
            rating={cafe.ratingAverage} 
            reviewCount={cafe.reviewCount} 
            className="shrink-0 ml-2" 
          />
        </div>

        <CafeLocation 
          location={`${cafe.city}, ${cafe.state}`} 
          className="mb-3" 
        />

        <div className="flex items-center gap-3 mb-3">
          <CafePrice priceRange={cafe.priceRange} />
          <span className="text-[10px] uppercase tracking-widest text-brand-muted font-bold">
            {cafe.coffeeType || "Specialty Coffee"}
          </span>
        </div>

        {cafe.recommendationReason && (
          <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200/70 text-amber-900 text-xs flex items-center justify-between gap-1.5 font-medium">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="truncate">{cafe.recommendationReason}</span>
            </div>
            {cafe.matchScore ? (
              <span className="shrink-0 text-[10px] font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded">
                {cafe.matchScore}%
              </span>
            ) : null}
          </div>
        )}

        {!cafe.recommendationReason && cafe.similarityReasons && cafe.similarityReasons.length > 0 && (
          <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-stone-100/80 border border-stone-200/60 text-stone-700 text-xs flex items-center gap-1.5 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span className="truncate">{cafe.similarityReasons[0]}</span>
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-brand-border flex flex-col gap-3">
          <CafeAmenities amenities={cafe.amenities?.map(a => a.amenity) || []} max={2} />
          <CafePaymentModes modes={cafe.acceptedPayments} variant="compact" />
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5" aria-live="polite">
              <div className="h-1.5 w-1.5 rounded-full bg-brand-success animate-pulse" aria-hidden="true" />
              <span className="text-[10px] font-bold text-brand-success uppercase tracking-widest">
                {cafe.isOpen247 ? 'Open 24/7' : t("cafe.openNow")}
              </span>
            </div>
            {cafe.verified && (
              <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-brand-border/50 text-brand-muted font-medium">
                {t("cafe.verified")}
              </Badge>
            )}
          </div>
        </div>
      </div>
      <CollectionPicker 
        cafeId={cafe.id}
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
      />
    </Card>
  );
}
