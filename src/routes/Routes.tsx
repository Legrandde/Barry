import { lazy, Suspense, type ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import Portfolio from "../pages/Portfolio";
import { ContentProvider } from "../contexts/ContentContext";

function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(load);
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-gray-950 text-gray-300">Chargement...</div>}>
      <Page />
    </Suspense>
  );
}

export const Router = createBrowserRouter([
  {
    path: "/",
    element: (
      <ContentProvider>
        <Portfolio />
      </ContentProvider>
    ),
  },
  {
    element: lazyPage(() => import("../pages/admin/AdminRoot")),
    children: [
      {
        path: "/lamougoun",
        element: lazyPage(() => import("../pages/admin/AdminLogin")),
      },
      {
        path: "/admin",
        element: lazyPage(() => import("../pages/admin/AdminLayout")),
        children: [
          { index: true, element: lazyPage(() => import("../pages/admin/AdminDashboard")) },
          { path: "prospection", element: lazyPage(() => import("../pages/admin/Prospection")) },
          { path: "prospection/:id", element: lazyPage(() => import("../pages/admin/ProspectDetail")) },
          { path: "sections/:key", element: lazyPage(() => import("../pages/admin/SectionEditor")) },
          { path: "collections/:collection", element: lazyPage(() => import("../pages/admin/CollectionManager")) },
          { path: "messages", element: lazyPage(() => import("../pages/admin/Messages")) },
          { path: "media", element: lazyPage(() => import("../pages/admin/MediaLibrary")) },
          { path: "compte", element: lazyPage(() => import("../pages/admin/AdminAccount")) },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
