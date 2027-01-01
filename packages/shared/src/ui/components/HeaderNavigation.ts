export interface HeaderNavigationItem {
	label: string;
	href: string;
	onclick?: (event: MouseEvent) => void;
	children?: HeaderNavigationItem[];
}
