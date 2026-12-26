import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { ToastViewport } from './components/ToastViewport';
import { SeoHead } from './components/SeoHead';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { AboutPage } from './pages/AboutPage';
import { FaqPage } from './pages/FaqPage';
import { CartCheckoutPage } from './pages/CartCheckoutPage';
import { AuthAccountPage } from './pages/AuthAccountPage';
import { AdminPage } from './pages/AdminPage';
import { SellOnVrindartPage } from './pages/SellOnVrindartPage';
import { CreatorsDirectoryPage } from './pages/CreatorsDirectoryPage';
import { CreatorStorePage } from './pages/CreatorStorePage';
import { CreatorDashboardPage } from './pages/CreatorDashboardPage';
import { LegalCompliancePage } from './pages/LegalCompliancePage';

function StorefrontShell() {
  const { route } = useStore();

  const renderPage = () => {
    switch (route.page) {
      case 'home':
        return <HomePage />;
      case 'shop':
        return <ShopPage initialCategory={route.category} initialQuery={route.q} />;
      case 'product':
        return <ProductDetailPage productId={route.id} />;
      case 'about':
        return <AboutPage />;
      case 'faq':
        return <FaqPage />;
      case 'cart':
        return <CartCheckoutPage />;
      case 'auth':
        return <AuthAccountPage />;
      case 'admin':
        return <AdminPage />;
      case 'sell':
        return <SellOnVrindartPage />;
      case 'creators':
        return <CreatorsDirectoryPage />;
      case 'creator':
        return <CreatorStorePage slug={route.slug} />;
      case 'creator-dashboard':
        return <CreatorDashboardPage />;
      case 'legal':
        return <LegalCompliancePage initialSection={route.section} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#1C1A17]">
      <SeoHead />
      <Navbar />
      <div className="flex-1">{renderPage()}</div>
      <Footer />
      <CartDrawer />
      <ToastViewport />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StorefrontShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
