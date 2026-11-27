import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import { Loader } from "./components/ui";
import Admin from "./pages/Admin";
import { Login, Register, Welcome } from "./pages/Auth";
import Closing from "./pages/Closing";
import CollecteView from "./pages/CollecteView";
import Create from "./pages/Create";
import Dashboard from "./pages/Dashboard";
import Join from "./pages/Join";
import Pay, { Receipt } from "./pages/Pay";
import PayVendor from "./pages/PayVendor";
import { Profile, Settings } from "./pages/Profile";
import Search from "./pages/Search";
import Share from "./pages/Share";
import Validation from "./pages/Validation";
import VendorConfirm from "./pages/VendorConfirm";

function Private({ children, staff }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loader />;
  if (!user) return <Navigate to={`/connexion?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (staff && !user.is_staff) return <Navigate to="/app" replace />;
  return children;
}

function Public({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Loader />;
  return user ? <Navigate to="/app" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Public><Welcome /></Public>} />
      <Route path="/connexion" element={<Public><Login /></Public>} />
      <Route path="/inscription" element={<Public><Register /></Public>} />
      <Route path="/c/:slug" element={<Join />} />
      <Route path="/prestataire/:token" element={<VendorConfirm />} />
      <Route element={<Private><Layout /></Private>}>
        <Route path="/app" element={<Dashboard />} />
        <Route path="/archives" element={<Dashboard archived />} />
        <Route path="/recherche" element={<Search />} />
        <Route path="/profil" element={<Profile />} />
        <Route path="/parametres" element={<Settings />} />
        <Route path="/nouvelle" element={<Create />} />
        <Route path="/collectes/:id" element={<CollecteView />} />
        <Route path="/collectes/:id/partager" element={<Share />} />
        <Route path="/collectes/:id/payer" element={<Pay />} />
        <Route path="/recu/:ref" element={<Receipt />} />
        <Route path="/collectes/:id/payer-prestataire" element={<PayVendor />} />
        <Route path="/paiements/:pid" element={<Validation />} />
        <Route path="/collectes/:id/cloture" element={<Closing />} />
        <Route path="/admin" element={<Private staff><Admin /></Private>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
