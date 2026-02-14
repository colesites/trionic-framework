import type { CSSProperties } from "react";
export interface TrionicImageLoaderArgs {
    src: string;
    width: number;
    quality: number;
}
export type TrionicImageLoader = (args: TrionicImageLoaderArgs) => string;
export interface TrionicStaticImageData {
    src: string;
    width: number;
    height: number;
    blurDataURL?: string;
}
interface SharedImageProps {
    src: string | TrionicStaticImageData;
    alt: string;
    priority?: boolean;
    quality?: number;
    placeholder?: "blur" | "empty" | false;
    sizes?: string;
    loading?: "eager" | "lazy";
    className?: string;
    style?: CSSProperties;
    fill?: boolean;
    unoptimized?: boolean;
    loader?: TrionicImageLoader;
}
type SizedImageProps = SharedImageProps & {
    fill?: false;
    width?: number;
    height?: number;
};
type FillImageProps = SharedImageProps & {
    fill: true;
    width?: number;
    height?: number;
};
export type TrionicImageProps = SizedImageProps | FillImageProps;
export declare function Image(props: TrionicImageProps): import("react/jsx-runtime").JSX.Element;
export {};
