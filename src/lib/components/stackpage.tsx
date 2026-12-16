import {
  useState,
  useRef,
  useEffect,
  ReactNode,
  useCallback,
  useMemo,
  lazy,
  Suspense,
} from "react";
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  TrashIcon,
  CloudArrowDownIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  EyeIcon,
  BoltIcon,
  ArrowLeftCircleIcon,
  PencilIcon,
  InformationCircleIcon,
  CubeIcon,
  CogIcon,
  DocumentTextIcon,
  ListBulletIcon,
  CircleStackIcon,
  MagnifyingGlassIcon,
  PhotoIcon,
  HomeIcon,
} from "@heroicons/react/24/outline";

import {
  GridStackProvider,
  GridStackRender,
  GridStackRenderProvider,
} from "..";
import { GridStackOptions, GridStackWidget, GridStack } from "gridstack";
import {
  gridOptions,
  subGridOptions,
  PageProps,
  getComponentMap,
  getComponentProps,
  ComponentMapProvider,
  ComponentCatalogProvider,
  ComponentPropsProvider,
  GoBackListFn,
  LoadLayoutFn,
  SaveLayoutFn,
  FileUploadFn,
  PickExistingAssetFn,
  CustomActionFn,
} from "./stackoptions";

import StackActions, { StackActionsRef } from "./stackactions";
import { GridStackDropEvent } from "../gridstack/grid-stack-render-provider";
import { StackPageProvider } from "./StackPageProvider";
import { useStackPage } from "./StackPageContext";
import { StatusButton } from "./StatusButton";
import { TooltipButton } from "./TooltipButton";
import { GetHostDataSourcesFn, HostFunctionDataSource, StackI18n } from "./types";
import { DataSourceService } from "./DataSourceService";
import { resolveParams, type ParamContext } from "../utils/paramResolver";
import { useReactiveDataSources } from "./useReactiveDataSources";
import { PageEventsDialog } from "./PageEventsDialog";
import {
  applyPrefetchedDataToSource,
  collectBindingSourceIdsFromLayout,
  stripRuntimeDataFromSource,
  stripRuntimeBoundValuesFromLayout,
} from "../utils/pagePersistence";
import ExternalDragSourceContext from "./ExternalDragSourceContext";
import { v4 as uuidv4 } from "uuid";
import "../styles/index.css";
import { useT, StackI18nProvider } from './StackI18nProvider';

const PageInfoDialogLazy = lazy(() =>
  import("./pageinfodialog").then((module) => ({
    default: module.PageInfoDialog,
  }))
);

const ComponentsTabLazy = lazy(() =>
  import("./ComponentsTab").then((module) => ({
    default: module.ComponentsTab,
  }))
);
const PropertiesTabLazy = lazy(() =>
  import("./PropertiesTab").then((module) => ({
    default: module.PropertiesTab,
  }))
);
const PageTabLazy = lazy(() =>
  import("./PageTab").then((module) => ({
    default: module.PageTab,
  }))
);
const ListTabLazy = lazy(() =>
  import("./ListTab").then((module) => ({
    default: module.ListTab,
  }))
);
const DataSourceTabLazy = lazy(() =>
  import("./DataSourceTab").then((module) => ({
    default: module.DataSourceTab,
  }))
);
const SearchTabLazy = lazy(() =>
  import("./SearchTab").then((module) => ({
    default: module.SearchTab,
  }))
);
const GalleryTabLazy = lazy(() =>
  import("./GalleryTab").then((module) => ({
    default: module.GalleryTab,
  }))
);
const EstateGalleryTabLazy = lazy(() =>
  import("./EstateGalleryTab").then((module) => ({
    default: module.EstateGalleryTab,
  }))
);

const DialogLoadingFallback = () => {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black bg-opacity-30">
      <div className="bg-white rounded-lg shadow px-4 py-3 text-sm text-gray-700">
        {t("Loading dialog...")}
      </div>
    </div>
  );
};

export interface StackPageOptions {
  options: any; // Define any specific options for the StackPage here
}

export interface StackPageProps {
  pageid: string;
  pageMode: "edit" | "preview" | "view";
  onLoadLayout: LoadLayoutFn;
  onSaveLayout?: SaveLayoutFn;
  gobackList?: GoBackListFn;
  componentMapProvider?: ComponentMapProvider;
  componentCatalogProvider?: ComponentCatalogProvider;
  componentPropsProvider?: ComponentPropsProvider;
  onFileUpload?: FileUploadFn;
  /** Optional: show "Choose from gallery" on file fields and let the host pick an existing asset. */
  onPickExistingAsset?: PickExistingAssetFn;
  onCustomAction?: CustomActionFn;

  options?: StackPageOptions;
  children?: ReactNode;
  // 新增：获取宿主数据源的函数
  getHostDataSources?: GetHostDataSourcesFn;
  i18n?: StackI18n;
  estateFeatureEnabled?: boolean;
  /**
   * URL search params for dynamic datasource params, e.g.
   * Object.fromEntries(useSearchParams()). Exposed to datasource
   * `parameters` as the `{{query.*}}` namespace. Domain-agnostic;
   * see docs/planning/13_stackpage_dynamic_datasource_params_spec.md.
   */
  urlQuery?: Record<string, string>;
}

// Mobile detection hook
const useMobile = () => {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);

    return () => {
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  return isMobile;
};

// Helper function to get icons for tabs
const getTabIcon = (tab: string) => {
  const iconClass = "w-5 h-5";
  switch (tab) {
    case "components":
      return <CubeIcon className={iconClass} />;
    case "properties":
      return <CogIcon className={iconClass} />;
    case "page":
      return <DocumentTextIcon className={iconClass} />;
    case "list":
      return <ListBulletIcon className={iconClass} />;
    case "datasource":
      return <CircleStackIcon className={iconClass} />;
    case "search":
      return <MagnifyingGlassIcon className={iconClass} />;
    case "gallery":
      return <PhotoIcon className={iconClass} />;
    case "estate-gallery":
      return <HomeIcon className={iconClass} />;
    default:
      return <CubeIcon className={iconClass} />;
  }
};

const clampOpacity = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(0, Math.min(1, parsed));
};

const cssColorWithOpacity = (color: string, opacity: number) => {
  const alpha = clampOpacity(opacity);
  const normalizedColor = String(color || "").trim();
  if (!normalizedColor || alpha >= 1) {
    return normalizedColor || "transparent";
  }

  const toRgba = (rgbValue: string) => {
    const match = rgbValue
      .replace(/\s+/g, "")
      .match(/^rgba?\((\d+),(\d+),(\d+)(?:,([\d.]+))?\)$/i);
    if (!match) return normalizedColor;
    const [, r, g, b] = match;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const hexMatch = normalizedColor.match(/^#([0-9a-f]{3,8})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    const expand = (value: string) =>
      value.length === 1 ? value + value : value;
    const parsedHex =
      hex.length === 3
        ? {
            r: parseInt(expand(hex[0]), 16),
            g: parseInt(expand(hex[1]), 16),
            b: parseInt(expand(hex[2]), 16),
          }
        : hex.length === 4
          ? {
              r: parseInt(expand(hex[0]), 16),
              g: parseInt(expand(hex[1]), 16),
              b: parseInt(expand(hex[2]), 16),
            }
          : hex.length >= 6
            ? {
                r: parseInt(hex.slice(0, 2), 16),
                g: parseInt(hex.slice(2, 4), 16),
                b: parseInt(hex.slice(4, 6), 16),
              }
            : null;
    if (parsedHex) {
      return `rgba(${parsedHex.r}, ${parsedHex.g}, ${parsedHex.b}, ${alpha})`;
    }
  }

  if (normalizedColor.startsWith("rgb")) {
    return toRgba(normalizedColor);
  }

  if (typeof document !== "undefined") {
    const probe = document.createElement("span");
    probe.style.color = normalizedColor;
    probe.style.display = "none";
    document.body.appendChild(probe);
    const computed = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    return toRgba(computed);
  }

  return normalizedColor;
};

const EDIT_DROP_ZONE_ROWS = 4;

export function ensureEditorDropZone(options: GridStackOptions | GridStackWidget[]): GridStackOptions {
  const children = Array.isArray(options) ? options : options?.children || [];
  const baseOptions = Array.isArray(options) ? { ...gridOptions } : { ...options };
  const maxBottom = children.reduce((bottom, child) => {
    const y = Number(child?.y) || 0;
    const h = Math.max(1, Number(child?.h) || 1);
    return Math.max(bottom, y + h);
  }, 0);
  const configuredMinRow = Array.isArray(options) ? 0 : Number(options.minRow) || 0;
  const minRow = Math.max(configuredMinRow, maxBottom + EDIT_DROP_ZONE_ROWS);
  return { ...baseOptions, minRow, children };
}

/**
 * Remove editor-only minRow expansion before persistence. Existing children
 * restore their initial minRow; new sub-grids retain the standard nested-grid
 * default instead of losing minRow altogether.
 */
export function restorePersistedGridMinRows(
  layout: GridStackOptions | GridStackWidget[] | undefined,
  base: GridStackOptions | undefined,
  fallbackMinRow?: number,
): GridStackOptions | GridStackWidget[] | undefined {
  if (!layout) return layout;
  if (Array.isArray(layout)) {
    return layout.map((child) => {
      const baseChild = base?.children?.find((candidate) => candidate.id === child.id);
      return child.subGridOpts
        ? { ...child, subGridOpts: restorePersistedGridMinRows(child.subGridOpts, baseChild?.subGridOpts, baseChild ? undefined : subGridOptions.subGridOpts?.minRow) as any }
        : child;
    });
  }

  const restored: GridStackOptions = { ...layout };
  if (base && Object.prototype.hasOwnProperty.call(base, "minRow")) {
    restored.minRow = base.minRow;
  } else if (fallbackMinRow !== undefined) {
    restored.minRow = fallbackMinRow;
  } else {
    delete restored.minRow;
  }
  restored.children = (layout.children || []).map((child) => {
    const baseChild = base?.children?.find((candidate) => candidate.id === child.id);
    return child.subGridOpts
      ? { ...child, subGridOpts: restorePersistedGridMinRows(child.subGridOpts, baseChild?.subGridOpts, baseChild ? undefined : subGridOptions.subGridOpts?.minRow) as any }
      : child;
  });
  return restored;
}

type EditorTabKey =
  | "components"
  | "properties"
  | "page"
  | "list"
  | "datasource"
  | "search"
  | "gallery"
  | "estate-gallery";

const getEditorTabs = (estateFeatureEnabled: boolean): EditorTabKey[] => {
  const baseTabs: EditorTabKey[] = [
    "components",
    "properties",
    "page",
    "list",
    "datasource",
    "search",
    "gallery",
  ];
  return estateFeatureEnabled ? [...baseTabs, "estate-gallery"] : baseTabs;
};

// Main StackPage Content Component
const StackPageContent = ({
  pageid,
  pageMode,
  onSaveLayout,
  onLoadLayout,
  componentMapProvider,
  componentCatalogProvider,
  componentPropsProvider,
  gobackList,
  onFileUpload,
  onPickExistingAsset,
  onCustomAction,
  getHostDataSources,
  children,
  estateFeatureEnabled = false,
  urlQuery,
}: StackPageProps) => {
  const [currentMode, setCurrentMode] = useState<"edit" | "preview" | "view">(
    pageMode,
  );

  const t = useT();

  // Tab label mapping
  const TAB_LABELS: Record<string, string> = {
    components: t("Components"),
    properties: t("Properties"),
    page: t("Page"),
    list: t("List"),
    datasource: t("Data Source"),
    search: t("Search"),
    gallery: t("Gallery"),
    "estate-gallery": t("Property Gallery"),
  };

  const editorTabs = useMemo(
    () => getEditorTabs(estateFeatureEnabled),
    [estateFeatureEnabled],
  );

  const isMobile = useMobile();
  const [showEditor, setShowEditor] = useState<boolean>(!isMobile);
  const [pageEventsOpen, setPageEventsOpen] = useState<boolean>(false);
  const [pageEventsLayout, setPageEventsLayout] = useState<any>(undefined);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const initialLoadRef = useRef(true);
  const [loadedTabs, setLoadedTabs] = useState<Set<EditorTabKey>>(
    new Set(["components"])
  );

  const {
    activeTab,
    setActiveTab,
    attributes,
    setPageAttributes,
    source,
    setSource,
    pageState: sharedState,
    replacePageState,
    setSelectedInstance,
    setSelectedComponent,
    widgetProps, // Add this to get widgetProps from context
  } = useStackPage();

  // Tier B: re-fetch datasources whose {{state.*}} params change at runtime.
  useReactiveDataSources({
    source,
    setSource,
    pageState: sharedState,
    urlQuery,
    pageid,
  });

  const [pageProps, setPageProps] = useState<PageProps>({
    id: pageid,
    type: "page",
    title: t("untitled page"),
    layout: gridOptions,
  });
  const [title, setTitle] = useState<string>();
  const [pageTitle, setPageTitle] = useState<string>();

  const [resetKey, setResetKey] = useState(0);
  const [initialOptions, setInitialOptions] =
    useState<GridStackOptions>(gridOptions);
  const [loadedPageId, setLoadedPageId] = useState<string | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const stackActionsRef = useRef<StackActionsRef>(null);

  const [dropEvent, setDropEvent] = useState<GridStackDropEvent>();
  const [showGridInfo, setShowGridInfo] = useState(false);
  const isPageLoading =
    Boolean(pageid) && (loadedPageId !== pageid || isReloading);

  // Update currentMode when pageMode prop changes
  useEffect(() => {
    setCurrentMode(pageMode);
  }, [pageMode]);

  useEffect(() => {
    if (estateFeatureEnabled) return;
    setLoadedTabs((prev) => {
      if (!prev.has("estate-gallery")) return prev;
      const next = new Set(prev);
      next.delete("estate-gallery");
      return next;
    });
    if (activeTab === "estate-gallery") {
      setActiveTab("gallery");
    }
  }, [estateFeatureEnabled, activeTab, setActiveTab]);

  useEffect(() => {
    setTimeout(() => {
      if (initialLoadRef.current && isMobile) {
        initialLoadRef.current = false;
        // Only set on initial load, not on subsequent resizes
        setShowEditor(!isMobile);
      }
    }, 100);
  }, [isMobile]);

  // Handle mode changes and update showMenubar accordingly
  useEffect(() => {
    if (currentMode === "preview" || currentMode === "view") {
      // When switching to preview or view mode, hide menubar
      setPageAttributes((prev: any) => ({
        ...prev,
        showMenubar: false,
      }));
    } else if (currentMode === "edit") {
      // When switching back to edit mode, show menubar
      setPageAttributes((prev: any) => ({
        ...prev,
        showMenubar: true,
      }));
    }
  }, [currentMode, setPageAttributes]);

  useEffect(() => {
    if (currentMode !== "edit") return;
    const currentTab = activeTab as EditorTabKey;
    setLoadedTabs((prev) => {
      if (prev.has(currentTab)) return prev;
      const next = new Set(prev);
      next.add(currentTab);
      return next;
    });
  }, [activeTab, currentMode]);

  /**
   * When switch mode, change draggable and resizable settings of grid
   */
  const applyEditMode = useCallback(function applyEditMode(
    grid: GridStack,
    editable: boolean,
  ) {
    if (!grid) return;

    grid.opts.acceptWidgets = editable;
    grid.opts.alwaysShowResizeHandle = editable ? true : false;

    // Keep the editor-only bottom drop area on the live GridStack instance.
    // Updating opts here avoids changing StackPageProvider's initialOptions,
    // which would destroy and recreate the grid when switching modes.
    const gridWithBaseMinRow = grid as GridStack & {
      __stackpageBaseMinRow?: number;
      __stackpageRefreshDropZone?: () => void;
    };
    const refreshDropZone = () => {
      const editableNow = Boolean(grid.opts.acceptWidgets);
      const baseMinRow = gridWithBaseMinRow.__stackpageBaseMinRow ?? (Number(grid.opts.minRow) || 0);
      gridWithBaseMinRow.__stackpageBaseMinRow = baseMinRow;
      const maxBottom = grid.engine.nodes.reduce(
        (bottom, node) => Math.max(bottom, (Number(node.y) || 0) + Math.max(1, Number(node.h) || 1)),
        0,
      );
      const editorMinRow = Math.max(baseMinRow, maxBottom + EDIT_DROP_ZONE_ROWS);
      const nextMinRow = editableNow ? editorMinRow : baseMinRow;
      if (Number(grid.opts.minRow) !== nextMinRow) grid.updateOptions({ minRow: nextMinRow });
    };
    if (!gridWithBaseMinRow.__stackpageRefreshDropZone) {
      // Read live acceptWidgets so preview -> edit does not retain the first
      // invocation's editable=false closure.
      gridWithBaseMinRow.__stackpageRefreshDropZone = refreshDropZone;
      grid.on("change", gridWithBaseMinRow.__stackpageRefreshDropZone);
      grid.on("resizestop", gridWithBaseMinRow.__stackpageRefreshDropZone);
    }
    refreshDropZone();

    if (editable) {
      grid.setStatic(false);
      grid.enableMove(true);
      grid.enableResize(true);
    } else {
      grid.enableMove(false);
      grid.enableResize(false);
      grid.setStatic(true);
    }

    // Keep nested grids in sync so loaded/added sub-grids do not fall back
    // to GridStack's default resize-handle auto-hide behavior after reload.
    grid.engine.nodes.forEach((node) => {
      if (node.subGrid) {
        applyEditMode(node.subGrid, editable);
      }
    });
  }, []);

  useEffect(() => {
    if (!stackActionsRef.current || !stackActionsRef.current._gridStack.value) {
      console.log("No GridStack available!");
      return;
    }
    applyEditMode(stackActionsRef.current?._gridStack.value, currentMode === "edit");
  }, [currentMode, applyEditMode]);

  const handleLoadLayout = useCallback(
    async (pageid: string): Promise<any> => {
      const loadedPageProps = await onLoadLayout(pageid);
      const persistedSource = stripRuntimeDataFromSource(loadedPageProps.source);
      const pageProps = {
        ...loadedPageProps,
        source: persistedSource,
      };
      let runtimeSource = persistedSource
        ? applyPrefetchedDataToSource(persistedSource, [])
        : undefined;

      // Load host data sources from the host app
      let hostDataSources: HostFunctionDataSource[] = [];
      if (getHostDataSources) {
        try {
          hostDataSources = await getHostDataSources();
          console.log(
            "[StackPage] Loaded host data sources:",
            hostDataSources.length,
          );

          // Register host data sources with DataSourceService
          DataSourceService.setHostDataSources(hostDataSources);
        } catch (error) {
          console.error("[StackPage] Failed to load host data sources:", error);
        }
      }

      // Pre-fetch data for dynamic sources used in bindings
      if (persistedSource && pageProps.layout) {
        try {
          const requiredSourceIds = collectBindingSourceIdsFromLayout(
            pageProps.layout,
          );

          // 2. Fetch data for these sources if they are dynamic
          if (requiredSourceIds.size > 0 && persistedSource.dataSources) {
            const updates: Array<{ id: string; result: any }> = [];

            // Runtime context for {{query.*}} / {{state.*}} / {{params.*}}
            // param tokens. Uses the freshly-loaded pageState (pre-fetch runs
            // before replacePageState) so initial/deep-link params resolve.
            const paramContext: ParamContext = {
              query: urlQuery || {},
              state: loadedPageProps.pageState || {},
              params: { pageid },
            };

            const requiredDataSources = persistedSource.dataSources.filter(
              (ds) => requiredSourceIds.has(ds.id) && ds.type !== "static",
            );
            const fetchedUpdates = await Promise.all(
              requiredDataSources.map(async (ds) => {
                try {
                  console.log(
                    `[StackPage] Pre-fetching data for source: ${ds.name} (${ds.id})`,
                  );
                  // Resolve dynamic tokens, then fetch with a clone whose
                  // `parameters` are the resolved concrete values. Replacing
                  // (not passing as 2nd arg) prevents DataSourceService from
                  // re-merging the raw {{tokens}} back on top.
                  const resolvedParams = resolveParams(
                    (ds as any).parameters,
                    paramContext,
                  );
                  const result = await DataSourceService.fetchDataSourceData(
                    { ...ds, parameters: resolvedParams } as typeof ds,
                    {},
                  );
                  return { id: ds.id, result };
                } catch (err) {
                  console.error(
                    `[StackPage] Failed to pre-fetch source ${ds.name}`,
                    err,
                  );
                  return null;
                }
              }),
            );
            updates.push(
              ...fetchedUpdates.filter(
                (update): update is {id: string; result: any} => update !== null,
              ),
            );

            // 3. Update a runtime-only source cache with fetched data
            if (updates.length > 0) {
              runtimeSource = applyPrefetchedDataToSource(
                persistedSource,
                updates,
              );
            }
          }
        } catch (error) {
          console.error("[StackPage] Error during data pre-fetching:", error);
        }
      }

      setPageProps(pageProps);
      setTitle(pageProps.title);
      setPageTitle(pageProps.title);
      setPageAttributes((prev: any) => pageProps.attributes || prev);
      replacePageState(pageProps.pageState || {});

      if (runtimeSource) {
        setSource(runtimeSource);
      } else {
        setSource({
          lists: [],
          dataSources: [],
        });
      }
      return pageProps.layout;
    },
    [onLoadLayout, getHostDataSources, replacePageState, setPageAttributes, setSource, urlQuery, pageid],
  );

  const handleReload = useCallback(async () => {
    if (pageid) {
      setIsReloading(true);
      try {
        setPageProps((prev) => ({ ...prev, id: pageid })); // Trigger re-render
        const gridOptions: any = await handleLoadLayout(pageid);
        setInitialOptions(gridOptions);
        // Force remount
        setResetKey((prev) => prev + 1);
        clearSelectedData();
        console.log(`Reload layout: pageid ${pageid}, props id ${pageProps?.id}`);
      } finally {
        setLoadedPageId(pageid);
        setIsReloading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageid, handleLoadLayout]);

  // Load layout when component mounts or pageid changes
  useEffect(() => {
    const loadLayout = async () => {
      if (pageid) {
        try {
          await handleReload();
        } catch (error) {
          console.error("Failed to load layout:", error);
        }
      }
    };
    loadLayout();
  }, [pageid, handleReload]);

  const handleGoBack = () => {
    if (gobackList) {
      gobackList();
    }
  };

  // Function to update layout with new props from context
  const updateLayoutWithNewProps = (
    layout: GridStackOptions | GridStackWidget[],
    widgetProps: Map<string, object>,
  ): GridStackOptions | GridStackWidget[] => {
    if (!layout) return layout;

    // Handle both GridStackOptions (with children) and GridStackWidget[] array
    const children = Array.isArray(layout)
      ? layout
      : (layout as GridStackOptions).children;

    if (!children) return layout;

    const getUpdatedPropsForWidget = (widgetId: any) => {
      if (widgetId == null) return undefined;

      // Fast path: exact key lookup.
      const direct = widgetProps.get(widgetId as any);
      if (direct) return direct;

      // Fallback: handle string/number id mismatch.
      const normalizedId = String(widgetId);
      for (const [key, value] of widgetProps.entries()) {
        if (String(key) === normalizedId) return value;
      }
      return undefined;
    };

    const updateWidgetNode = (node: GridStackWidget): GridStackWidget => {
      let updatedNode = node;
      const updatedProps = getUpdatedPropsForWidget(node.id);

      // Update content props for this node when new widget props exist.
      if (updatedProps) {
        try {
          let contentObj = { name: "", props: {} as Record<string, any> };
          if (node.content) {
            contentObj = JSON.parse(node.content);
          }
          contentObj.props = { ...contentObj.props, ...updatedProps };
          updatedNode = {
            ...updatedNode,
            content: JSON.stringify(contentObj),
          };
        } catch (error) {
          console.error(`Error updating props for widget ${node.id}:`, error);
        }
      }

      // Recursively update subgrid children as well.
      if (updatedNode.subGridOpts?.children?.length) {
        updatedNode = {
          ...updatedNode,
          subGridOpts: {
            ...updatedNode.subGridOpts,
            children: updatedNode.subGridOpts.children.map((childNode) =>
              updateWidgetNode(childNode as GridStackWidget)
            ),
          },
        };
      }

      return updatedNode;
    };

    const updatedChildren = children.map((child: GridStackWidget) =>
      updateWidgetNode(child)
    );

    // Return the updated layout with the same structure
    if (Array.isArray(layout)) {
      return updatedChildren;
    } else {
      return {
        ...layout,
        children: updatedChildren,
      };
    }
  };

  /**
   * Delete result of API and Host-function binding datasource when save
   * because when loading, re-fetched new data
   * @returns
   */
  const getCurrentPageProps = () => {
    let layout = stackActionsRef.current?.saveLayout();
    if (layout) {
      // Update the layout with the latest props from context
      layout = updateLayoutWithNewProps(layout, widgetProps);
      // Bound values are runtime DataSource results. Persist only the binding
      // definition; data is fetched and resolved again when the page loads.
      layout = stripRuntimeBoundValuesFromLayout(layout);
      layout = restorePersistedGridMinRows(layout, initialOptions);
    }
    const savedSource = stripRuntimeDataFromSource(source);
    const currentPageId = String(pageid || pageProps?.id || "").trim();
    const currentPageProps: PageProps = {
      ...pageProps,
      id: currentPageId,
      layout: layout,
      attributes: attributes,
      pageState: sharedState,
      source: savedSource,
      type: attributes.type,
      title: attributes.title,
      status: attributes.status,
      published_at: attributes.published_at,
    };
    return currentPageProps;
  };

  // Default handlers
  const handleSave = async () => {
    if (onSaveLayout) {
      const savedPageProps = getCurrentPageProps();
      await onSaveLayout(savedPageProps);
    }
  };

  const clearSelectedData = () => {
    setSelectedComponent(null);
    setSelectedInstance(null);
  };

  const handleClear = () => {
    if (
      confirm(t("Are you sure you want to clear all data? This cannot be undone."))
    ) {
      setInitialOptions(gridOptions);
      // Force remount
      setResetKey((prev) => prev + 1);

      clearSelectedData();
    }
  };

  // Hidden file input used by the Import toolbar button.
  const importFileRef = useRef<HTMLInputElement>(null);

  // Whitelist a page to a PORTABLE export payload. Only layout/content fields
  // are included. User info (created_by / updated_by) and site-specific
  // identity (id / slug / public_path / group_id / tag / timestamps) are
  // intentionally omitted so an exported page carries NO user information and
  // can be imported on another site (e.g. a test site).
  const toPortablePageExport = (page: any) => {
    const p = page || {};
    return {
      __stackpage_export: 1,
      version: 1,
      exported_at: new Date().toISOString(),
      page: {
        type: p.type,
        title: p.title,
        excerpt: p.excerpt,
        image: p.image,
        status: p.status,
        attributes: p.attributes ?? {},
        pageState: p.pageState ?? {},
        layout: p.layout ?? {},
        source: p.source ?? { lists: [], dataSources: [] },
      },
    };
  };

  const handleExport = () => {
    try {
      const page = getCurrentPageProps() as any;
      const payload = toPortablePageExport(page);
      const base =
        String(page?.title || page?.slug || page?.id || "page")
          .trim()
          .replace(/[^\w.-]+/g, "_")
          .slice(0, 60) || "page";
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stackpage-${base}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("[StackPage] export failed:", error);
    }
  };

  const applyImportedPage = (incoming: any) => {
    const importedAttributes =
      incoming?.attributes && typeof incoming.attributes === "object"
        ? incoming.attributes
        : {};
    const currentPageId = String(pageid || pageProps?.id || "").trim();
    const nextTitle =
      incoming?.title ?? importedAttributes.title ?? pageProps?.title;
    const nextSource =
      incoming?.source && typeof incoming.source === "object"
        ? incoming.source
        : { lists: [], dataSources: [] };
    const nextLayout = incoming?.layout ?? {};

    // Keep the CURRENT page identity — an imported file never carries an id,
    // so Save writes to the page currently open on this site.
    setPageProps((prev) => ({
      ...prev,
      id: currentPageId,
      type: incoming?.type ?? importedAttributes.type ?? prev?.type,
      title: nextTitle,
      excerpt: incoming?.excerpt,
      image: incoming?.image,
      status: incoming?.status ?? importedAttributes.status ?? prev?.status,
      attributes: importedAttributes,
      pageState: incoming?.pageState ?? {},
      layout: nextLayout,
      source: nextSource,
    }));
    setTitle(nextTitle);
    setPageTitle(nextTitle);
    setPageAttributes(() => importedAttributes);
    replacePageState(incoming?.pageState || {});
    setSource(nextSource);
    setInitialOptions(nextLayout as any);
    // Force the grid to remount with the imported layout (same as reload).
    setResetKey((prev) => prev + 1);
    clearSelectedData();
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incoming =
        parsed && parsed.__stackpage_export ? parsed.page : parsed;
      if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
        throw new Error("Not a valid StackPage export file");
      }
      applyImportedPage(incoming);
    } catch (error) {
      console.error("[StackPage] import failed:", error);
      alert(t("Import failed: the selected file is not a valid page export."));
    }
  };

  const handleTitleEdit = () => {
    setIsEditingTitle(true);
  };

  const handleTitleSave = () => {
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleTitleSave();
    } else if (e.key === "Escape") {
      setPageTitle(title);
      setIsEditingTitle(false);
    }
  };

  const handleDragStart = (e: React.DragEvent, componentType: string) => {
    e.dataTransfer.setData("text/plain", componentType);
    e.dataTransfer.effectAllowed = "copy";
  };

  // Add handler for widget selection from gridstack
  const handleWidgetSelect = useCallback(
    (widgetData: { id: string; name: string; props: object }) => {
      const instance = {
        id: widgetData.id,
        type: widgetData.name,
        props: widgetData.props,
      };

      setSelectedInstance(instance);
      setSelectedComponent(widgetData.name);
      setActiveTab("properties");
    },
    [setSelectedInstance, setSelectedComponent, setActiveTab],
  );

  /**
   * Make sure grid and subgrid receive drop event dragged from out of grid area.
   * And trigger drop event handler to create widget or subgrid
   * @param grid 
   */
  const setupExternalDropForGrid = (grid: GridStack) => {
    GridStack.setupDragIn(".grid-stack-item-widget", {
      helper: "clone",
      appendTo: "body",
      scroll: false,
    });

    GridStack.setupDragIn(".gs-external", {
      helper: "clone",
      appendTo: "body",
      scroll: false,
    });

    grid.on("dropped", (_event, _prev, newNode) => {
      if (!newNode) return;

      const el: any = newNode.el;
      const type = el.dataset.gsType;
      if (!type) return;

      setDropEvent({
        name: type,
        id: uuidv4(),
        x: newNode.x ?? 0,
        y: newNode.y ?? 0,
        w: type === "SubGrid" ? 12 : 4, // SubGrid takes full width
        h: type === "SubGrid" ? 6 : 4,  // SubGrid is taller
        // dragged component with real props "dataset-gs-props" specified
        props: el.dataset.gsProps
          ? JSON.parse(el.dataset.gsProps)
          : undefined,
      });
      //change current grid to drop event grid
      stackActionsRef.current?._currentGridStack?.set(grid);
      grid.removeWidget(el, true);
    });
  };


  useEffect(() => {
    if (dropEvent && stackActionsRef.current) {
      if (dropEvent.name !== "SubGrid") {
        const props = {
          ...getComponentProps(componentPropsProvider)[dropEvent.name],
          // from real dropped component has specified props, 
          // such as search result
          ...dropEvent.props,
        };
        const targetGrid = stackActionsRef.current?._currentGridStack?.value as any;
        stackActionsRef.current.addWidget((_id) => ({
          ...dropEvent,
          sizeToContent: true,
          content: JSON.stringify({
            name: dropEvent.name,
            props: props,
          }),
        }), targetGrid);
        if (targetGrid) applyEditMode(targetGrid, currentMode === "edit");
      } else {
        stackActionsRef.current.addSubGrid(
          (_id) => ({
            ...dropEvent,
            ...subGridOptions,
          }),
          (subGrid) => {
            // 🔥 Register drop + drag-in for THIS sub-grid
            setupExternalDropForGrid(subGrid);
            applyEditMode(subGrid, currentMode === "edit");
          }
        );
      }
    }
  }, [dropEvent, componentPropsProvider]);

  // Panel styles for different screen sizes
  const panelStyle = isMobile
    ? {
      width: "100vw",
      minWidth: "100vw",
      height: "calc(100% - var(--stackpage-top-spacing, 60px))",
      top: "var(--stackpage-top-spacing, 60px)",
      zIndex: 101 /** just greater than grid-stack */,
    }
    : {
      width: `480px`,
      minWidth: "300px",
      height: "100%",
      top: "0",
    };

  // Main content style
  const mainContentStyle = {
    margin: attributes.margin,
    padding: attributes.padding,
  };

  const pageBackgroundColor = useMemo(() => {
    const backgroundTransparent = Boolean(attributes.backgroundTransparent);
    const backgroundOpacity = clampOpacity(attributes.backgroundOpacity ?? 1);
    return backgroundTransparent
      ? "transparent"
      : cssColorWithOpacity(attributes.background, backgroundOpacity);
  }, [
    attributes.background,
    attributes.backgroundOpacity,
    attributes.backgroundTransparent,
  ]);

  const gridStackRootStyle = useMemo(() => {
    return {
      // The live GridStack minRow is expanded in applyEditMode; keep CSS
      // sizing mode-independent so switching edit/preview cannot reinitialize it.
      minHeight: "100%",
      width: "100%",
      // Keep the root transparent when a page image is present so the
      // independent image layer remains visible behind the widgets.
      backgroundColor: attributes.image ? "transparent" : pageBackgroundColor,
    };
  }, [
    attributes.image,
    pageBackgroundColor,
  ]);

  const containerStyle =
    currentMode === "edit"
      ? {
          height: "calc(100vh - var(--stackpage-top-spacing, 0px))",
          overflow: "hidden" as const,
        }
      : undefined;

  return (
    <GridStackProvider key={resetKey} initialOptions={initialOptions}>
      <div
        className="text-black flex flex-col stack-page-container h-full min-h-0 bg-transparent"
        style={containerStyle}
      >
        {/* Toolbar - Only show in edit mode */}
        {currentMode === "edit" && (
          <header className="mx-2 p-4 bg-white shadow relative">
            <div className="flex flex-col md:flex-row md:items-center text-lg">
              {/* Title and Description - Left side */}
              <div className="flex-1 mb-3 sm:mb-0 min-w-0">
                <div className="flex items-center gap-2">
                  {isEditingTitle ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={pageTitle}
                        onChange={(e) => setPageTitle(e.target.value)}
                        onKeyDown={handleTitleKeyDown}
                        onBlur={handleTitleSave}
                        maxLength={100}
                        className="text-2xl font-bold border-b-2 border-blue-500 bg-transparent outline-none px-1"
                        autoFocus
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 group">
                      <h1 className="text-2xl font-bold truncate">
                        {pageTitle}
                      </h1>
                      <button
                        onClick={handleTitleEdit}
                        className="p-1 text-gray-400 hover:text-gray-600 group-hover:opacity-100 transition-opacity"
                      >
                        <PencilIcon className="stack-btn-icon" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Button Group - Right side */}
              <div className="flex flex-wrap gap-1 justify-end">
                {/* Back to List */}
                <TooltipButton
                  onClick={handleGoBack}
                  icon={<ArrowLeftIcon className="stack-btn-icon" />}
                  tooltip={t("Back to list")}
                  className="bg-gray-200 hover:bg-gray-300"
                />

                {/* Preview */}
                <TooltipButton
                  onClick={() => setCurrentMode("preview")}
                  icon={<EyeIcon className="stack-btn-icon" />}
                  tooltip={t("Preview")}
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                />

                {/* Page Events (whole-page interaction overview) */}
                <TooltipButton
                  onClick={() => {
                    try {
                      setPageEventsLayout(getCurrentPageProps().layout);
                    } catch {
                      setPageEventsLayout(undefined);
                    }
                    setPageEventsOpen(true);
                  }}
                  icon={<BoltIcon className="stack-btn-icon" />}
                  tooltip={t("Page Events")}
                  className="bg-amber-500 hover:bg-amber-600 text-white"
                />

                {/* Save */}
                <StatusButton
                  onClick={handleSave}
                  icon={<CloudArrowDownIcon className="stack-btn-icon" />}
                  label={t("Save")}
                  className="bg-green-600 hover:bg-green-700 text-white"
                  successMessage={t("Saved successfully!")}
                  errorMessage={t("Save failed")}
                />

                {/* Reload */}
                <StatusButton
                  onClick={handleReload}
                  icon={<ArrowPathIcon className="stack-btn-icon" />}
                  label={t("Reload")}
                  className="bg-green-600 hover:bg-green-700 text-white"
                  successMessage={t("Reloaded successfully")}
                  errorMessage={t("Failed to reload")}
                />

                {/* Export page JSON (portable, no user info). Up arrow = data
                    leaving the app to a file; label shows on PC (sm+). */}
                <TooltipButton
                  onClick={handleExport}
                  icon={<ArrowUpTrayIcon className="stack-btn-icon" />}
                  label={t("Export")}
                  tooltip={t("Export page (JSON)")}
                  className="bg-slate-600 hover:bg-slate-700 text-white"
                />

                {/* Import page JSON into the current editor. Down arrow = data
                    coming into the app from a file; label shows on PC (sm+). */}
                <TooltipButton
                  onClick={() => importFileRef.current?.click()}
                  icon={<ArrowDownTrayIcon className="stack-btn-icon" />}
                  label={t("Import")}
                  tooltip={t("Import page (JSON)")}
                  className="bg-slate-600 hover:bg-slate-700 text-white"
                />
                <input
                  ref={importFileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImportFile(file);
                    e.target.value = "";
                  }}
                />

                {/* Clear */}
                <TooltipButton
                  onClick={handleClear}
                  icon={<TrashIcon className="stack-btn-icon" />}
                  tooltip={t("Clear all data")}
                  className="bg-red-600 hover:bg-red-700 text-white"
                />

                {/* Page Info */}
                <TooltipButton
                  onClick={() => setShowGridInfo(true)}
                  icon={<InformationCircleIcon className="stack-btn-icon" />}
                  tooltip={t("Page Info & Settings")}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                />

                {/* Toggle Editor - Hide on mobile when panel is open */}
                {!isMobile && (
                  <TooltipButton
                    onClick={() => setShowEditor(!showEditor)}
                    icon={
                      showEditor ? (
                        <ChevronRightIcon className="stack-btn-icon" />
                      ) : (
                        <ChevronLeftIcon className="stack-btn-icon" />
                      )
                    }
                    tooltip={
                      showEditor
                        ? t("Hide Editor")
                        : t("Show Editor")
                    }
                    className="bg-gray-200 hover:bg-gray-300"
                  />
                )}
              </div>
            </div>
          </header>
        )}

        {/* Main Content Area */}
        <div className="flex flex-1 overflow-hidden relative">
          {/* Main Content */}
          <div
            className={`flex-1 transition-all duration-200 
              ${currentMode === "edit"
                ? "overflow-auto"
                : "overflow-hidden"
              }`}
            style={mainContentStyle}
          >
            <div className="h-full">
              <div className="bg-transparent rounded-lg shadow h-full flex flex-col">
                <div
                  className={`flex-1 relative p-0 grid-stack-mode-${currentMode}`}
                  style={{ backgroundColor: pageBackgroundColor }}
                >
                  {attributes.image && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 z-0 bg-center bg-cover bg-no-repeat pointer-events-none"
                      style={{
                        backgroundImage: `url("${attributes.image}")`,
                        opacity: clampOpacity(attributes.backgroundImageOpacity ?? 1),
                      }}
                    />
                  )}
                  {/* Render existing component instances */}
                  <div className="relative z-10 h-full">
                    <StackActions ref={stackActionsRef} />
                  {/* When page load reset drop event binding for view or edit mode.  */}
                  <GridStackRenderProvider
                    setupExternalDropForGrid={setupExternalDropForGrid}
                    className="grid-stack h-full min-h-0"
                    style={gridStackRootStyle}
                    onGridReady={(grid) => {
                      setupExternalDropForGrid(grid);
                      applyEditMode(grid, currentMode === "edit");
                    }}
                  >
                    {isPageLoading && currentMode !== "edit" ? (
                      <div
                        className="flex h-64 flex-col items-center justify-center gap-3 text-gray-500"
                        role="status"
                        aria-live="polite"
                      >
                        <span
                          className="stackpage-loading-spinner h-8 w-8 rounded-full border-4 border-gray-200 border-t-blue-600"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium">
                          {t("Loading...")}
                        </span>
                      </div>
                    ) : (
                      <GridStackRender
                        componentMap={getComponentMap(componentMapProvider)}
                        showMenubar={
                          currentMode !== "edit" ? false : attributes.showMenubar
                        }
                        onWidgetSelect={handleWidgetSelect}
                        currentMode={currentMode as any}
                      />
                    )}
                  </GridStackRenderProvider>
                  </div>

                  {/* Custom children content */}
                  {children}
                </div>
              </div>
            </div>
          </div>
          {/* Main Content End*/}

          {/* Editor Panel - Only show in edit mode when enabled */}
          {currentMode === "edit" && showEditor && (
            <>
              {/* Mobile Overlay */}
              {isMobile && (
                <div
                  className="relative inset-0 bg-black bg-opacity-50 z-40 stack-tab-panel-top-mobile"
                  onClick={() => setShowEditor(false)}
                />
              )}

              {/* Panel */}
              <div
                className={`flex flex-row bg-white shadow-lg border-l border-gray-200 ${isMobile
                  ? "fixed right-0 bottom-0 transform transition-transform duration-300"
                  : "relative"
                  }`}
                style={panelStyle}
              >
                {/* Close button for mobile */}
                {isMobile && (
                  <div className="absolute bottom-8 right-8 z-10">
                    <button
                      onClick={() => setShowEditor(false)}
                      className="p-3 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-colors"
                    >
                      <ChevronRightIcon className="stack-btn-icon" />
                    </button>
                  </div>
                )}

                {/* Tab Content */}
                <div className="flex-1 h-full min-h-0 overflow-hidden">
                  <ExternalDragSourceContext.Provider
                    value={{
                      registerDragSource: (el) => {
                        if (!el) return;
                        GridStack.setupDragIn([el], {
                          helper: "clone",
                          appendTo: "body",
                          scroll: false,
                        });
                      },
                    }}
                  >
                    {loadedTabs.has("components") && (
                      <div
                        style={{
                          display: activeTab === "components" ? "block" : "none",
                          height: "100%",
                        }}
                        className="h-full min-h-0 overflow-hidden"
                      >
                        <Suspense
                          fallback={
                            <div className="h-full flex items-center justify-center text-sm text-gray-500">
                              {t("Loading tab...")}
                            </div>
                          }
                        >
                          <ComponentsTabLazy
                            componentMapProvider={componentMapProvider}
                            componentCatalogProvider={componentCatalogProvider}
                            componentPropsProvider={componentPropsProvider}
                            onDragStart={handleDragStart}
                          />
                        </Suspense>
                      </div>
                    )}
                    {loadedTabs.has("search") && (
                      <div
                        style={{
                          display: activeTab === "search" ? "block" : "none",
                          height: "100%",
                        }}
                        className="h-full min-h-0 overflow-hidden"
                      >
                        <Suspense
                          fallback={
                            <div className="h-full flex items-center justify-center text-sm text-gray-500">
                              {t("Loading tab...")}
                            </div>
                          }
                        >
                          <SearchTabLazy
                            onCustomAction={onCustomAction}
                            onDragStart={handleDragStart}
                          />
                        </Suspense>
                      </div>
                    )}
                    {loadedTabs.has("gallery") && (
                      <div
                        style={{
                          display: activeTab === "gallery" ? "block" : "none",
                          height: "100%",
                        }}
                        className="h-full min-h-0 overflow-hidden"
                      >
                        <Suspense
                          fallback={
                            <div className="h-full flex items-center justify-center text-sm text-gray-500">
                              {t("Loading tab...")}
                            </div>
                          }
                        >
                          <GalleryTabLazy
                            onCustomAction={onCustomAction}
                            onDragStart={handleDragStart}
                          />
                        </Suspense>
                      </div>
                    )}
                    {loadedTabs.has("estate-gallery") && (
                      <div
                        style={{
                          display: activeTab === "estate-gallery" ? "block" : "none",
                          height: "100%",
                        }}
                        className="h-full min-h-0 overflow-hidden"
                      >
                        <Suspense
                          fallback={
                            <div className="h-full flex items-center justify-center text-sm text-gray-500">
                              {t("Loading tab...")}
                            </div>
                          }
                        >
                          <EstateGalleryTabLazy
                            onCustomAction={onCustomAction}
                            onDragStart={handleDragStart}
                          />
                        </Suspense>
                      </div>
                    )}
                  </ExternalDragSourceContext.Provider>

                  {loadedTabs.has("properties") && (
                    <div
                      style={{
                        display: activeTab === "properties" ? "block" : "none",
                        height: "100%",
                      }}
                      className="h-full min-h-0 overflow-hidden"
                    >
                      <Suspense
                        fallback={
                          <div className="h-full flex items-center justify-center text-sm text-gray-500">
                            {t("Loading tab...")}
                          </div>
                        }
                      >
                        <PropertiesTabLazy
                          onFileUpload={onFileUpload}
                          onPickExistingAsset={onPickExistingAsset}
                          onCustomAction={onCustomAction}
                          componentPropsProvider={componentPropsProvider}
                        />
                      </Suspense>
                    </div>
                  )}
                  {loadedTabs.has("page") && (
                    <div
                      style={{
                        display: activeTab === "page" ? "block" : "none",
                        height: "100%",
                      }}
                      className="h-full min-h-0 overflow-hidden"
                    >
                      <Suspense
                        fallback={
                          <div className="h-full flex items-center justify-center text-sm text-gray-500">
                            {t("Loading tab...")}
                          </div>
                        }
                      >
                        <PageTabLazy onFileUpload={onFileUpload} />
                      </Suspense>
                    </div>
                  )}
                  {loadedTabs.has("list") && (
                    <div
                      style={{
                        display: activeTab === "list" ? "block" : "none",
                        height: "100%",
                      }}
                      className="h-full min-h-0 overflow-hidden"
                    >
                      <Suspense
                        fallback={
                          <div className="h-full flex items-center justify-center text-sm text-gray-500">
                            {t("Loading tab...")}
                          </div>
                        }
                      >
                        <ListTabLazy />
                      </Suspense>
                    </div>
                  )}
                  {loadedTabs.has("datasource") && (
                    <div
                      style={{
                        display: activeTab === "datasource" ? "flex" : "none",
                        height: "100%",
                        overflow: "hidden",
                      }}
                      className="h-full min-h-0 flex-col"
                    >
                      <Suspense
                        fallback={
                          <div className="h-full flex items-center justify-center text-sm text-gray-500">
                            {t("Loading tab...")}
                          </div>
                        }
                      >
                        <DataSourceTabLazy />
                      </Suspense>
                    </div>
                  )}
                </div>

                {/* Vertical Tab Bar */}
                <div
                  className={`flex flex-col border-l border-gray-200 bg-gray-50 
                    ${isMobile ? "w-14 mx-[5px]" : "w-14 mx-[5px]"
                    }`}
                  style={{ height: "100%" }}
                >
                  {editorTabs.map((tab) => (
                      <button
                        key={tab}
                        className={`flex flex-col items-center justify-center py-4 px-2 text-xs font-medium transition-colors ${activeTab === tab
                          ? "text-blue-600 bg-blue-50 border-r-2 border-blue-600"
                          : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                        }`}
                      onClick={() => setActiveTab(tab)}
                      title={TAB_LABELS[tab] || tab}
                    >
                      {getTabIcon(tab)}
                      <span className="mt-1 capitalize">
                        {t(TAB_LABELS[tab] || tab)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        {/* Main Content Area End*/}

        {/* Mobile toggle button */}
        {currentMode === "edit" && isMobile && !showEditor && (
          <div className="fixed bottom-4 right-4 z-30">
            <button
              onClick={() => setShowEditor(true)}
              className="p-3 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-colors"
            >
              <ChevronLeftIcon className="stack-btn-icon" />
            </button>
          </div>
        )}

        {/* Floating Return Button - Show immediately in preview mode */}
        {currentMode === "preview" && (
          <div className="fixed inset-0 pointer-events-none z-50">
            <div className="absolute bottom-8 right-8 pointer-events-auto">
              <button
                onClick={() => setCurrentMode("edit")}
                className="flex items-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-all duration-300 transform hover:scale-105 group"
                title={t("Return to Edit Mode")}
              >
                <ArrowLeftCircleIcon className="stack-btn-icon group-hover:animate-bounce" />
                <span className="text-sm font-medium">
                  {t("Edit Mode")}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Floating Return Button - For view mode (external) */}
        {currentMode === "view" && gobackList && (
          <div className="fixed inset-0 pointer-events-none z-50">
            <div className="absolute bottom-8 right-8 pointer-events-auto">
              <button
                onClick={gobackList}
                className="flex items-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-all duration-300 transform hover:scale-105 group"
                title={t("Back to List")}
              >
                <ArrowLeftCircleIcon className="stack-btn-icon group-hover:animate-bounce" />
                <span className="text-sm font-medium">
                  {t("Back to List")}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* show page info */}
        {showGridInfo && (
          <Suspense fallback={<DialogLoadingFallback />}>
            <PageInfoDialogLazy
              isOpen={showGridInfo}
              pageInfo={getCurrentPageProps}
              resetOpenInfo={setShowGridInfo}
            />
          </Suspense>
        )}

        <PageEventsDialog
          open={pageEventsOpen}
          onClose={() => setPageEventsOpen(false)}
          layout={pageEventsLayout}
          t={t}
        />
      </div>
    </GridStackProvider>
  );
};

// Main exported component with StackPageProvider
const StackPage = (props: StackPageProps) => {
  const { i18n } = props;

  return (
    <StackI18nProvider i18n={i18n as any}>
      <StackPageProvider>
        <StackPageContent {...props} />
      </StackPageProvider>
    </StackI18nProvider>
  );
};

export default StackPage;
