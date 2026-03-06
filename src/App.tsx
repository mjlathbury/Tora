import React, { useState, useEffect, useMemo } from "react";
import { 
  Calendar as CalendarIcon, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Plus, 
  Info,
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  Shield,
  LayoutDashboard,
  FileText
} from "lucide-react";
import { 
  format, 
  eachDayOfInterval, 
  isSameDay, 
  parseISO, 
  addWeeks, 
  isBefore,
  startOfDay,
  addMonths,
  startOfYear
} from "date-fns";
import { DayPicker, DateRange } from "react-day-picker";
import "react-day-picker/style.css";
import { motion, AnimatePresence } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const ToraLogo = ({ className }: { className?: string }) => (
  <div className={cn("relative flex items-center justify-center overflow-hidden rounded-2xl", className)}>
    <img 
      src="https://i.ibb.co/mrtNBW3z/IMG-20260306-112607.jpg" 
      alt="TORA Logo" 
      className="w-full h-full object-contain"
      referrerPolicy="no-referrer"
    />
  </div>
);

interface User {
  id: number;
  name: string;
  email: string;
  employee_number: string;
  role: 'employee' | 'manager' | 'admin';
  contract_hours_per_week: number;
  entitlement_weeks: number;
  carry_over_hours: number;
  balances: { [year: string]: number };
}

interface LeaveRequest {
  id: number;
  user_id: number;
  user_name: string;
  user_employee_number: string;
  start_date: string;
  end_date: string;
  type: 'holiday' | 'unpaid';
  status: 'pending' | 'approved' | 'declined';
  total_hours: number;
  reason?: string;
  created_at: string;
}

interface BankHoliday {
  id: number;
  date: string;
  name: string;
}

const isClosedDay = (date: Date) => {
  const dateStr = format(date, 'yyyy-MM-dd');
  return (
    dateStr.endsWith('-01-01') || // New Year's Day
    dateStr.endsWith('-12-25') || // Christmas
    dateStr.endsWith('-12-26') || // Boxing Day
    dateStr === '2025-04-20' ||   // Easter Sunday 2025
    dateStr === '2026-04-05' ||   // Easter Sunday 2026
    dateStr === '2027-03-28' ||   // Easter Sunday 2027
    dateStr === '2028-04-16' ||   // Easter Sunday 2028
    dateStr === '2029-04-01'      // Easter Sunday 2029
  );
};

const STORAGE_KEYS = {
  USERS: 'tora_users',
  REQUESTS: 'tora_requests',
  THEME: 'tora_theme',
  USER_ID: 'tora_user_id'
};

const DEFAULT_BANK_HOLIDAYS: BankHoliday[] = [
  { id: 1, date: '2025-01-01', name: "New Year's Day" },
  { id: 2, date: '2025-04-18', name: "Good Friday" },
  { id: 3, date: '2025-04-20', name: "Easter Sunday (Closed)" },
  { id: 4, date: '2025-04-21', name: "Easter Monday" },
  { id: 5, date: '2025-05-05', name: "Early May Bank Holiday" },
  { id: 6, date: '2025-05-26', name: "Spring Bank Holiday" },
  { id: 7, date: '2025-08-25', name: "Summer Bank Holiday" },
  { id: 8, date: '2025-12-25', name: "Christmas Day (Closed)" },
  { id: 9, date: '2025-12-26', name: "Boxing Day (Closed)" },
  { id: 10, date: '2026-01-01', name: "New Year's Day" },
  { id: 11, date: '2026-04-03', name: "Good Friday" },
  { id: 12, date: '2026-04-05', name: "Easter Sunday (Closed)" },
  { id: 13, date: '2026-04-06', name: "Easter Monday" },
  { id: 14, date: '2026-05-04', name: "Early May Bank Holiday" },
  { id: 15, date: '2026-05-25', name: "Spring Bank Holiday" },
  { id: 16, date: '2026-08-31', name: "Summer Bank Holiday" },
  { id: 17, date: '2026-12-25', name: "Christmas Day (Closed)" },
  { id: 18, date: '2026-12-26', name: "Boxing Day (Closed)" }
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [bankHolidays, setBankHolidays] = useState<BankHoliday[]>([]);
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>();
  const [isUnpaid, setIsUnpaid] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  const bookedDates = useMemo(() => {
    if (!user) return [];
    // Only disable dates for the current user's approved or pending requests
    const userRequests = requests.filter(r => r.user_id === user.id && r.status !== 'declined');
    const dates: Date[] = [];
    userRequests.forEach(req => {
      try {
        const start = parseISO(req.start_date);
        const end = parseISO(req.end_date);
        eachDayOfInterval({ start, end }).forEach(date => dates.push(date));
      } catch (e) {
        console.error("Error parsing dates for bookedDates:", e);
      }
    });
    return dates;
  }, [user, requests]);

  const [userName, setUserName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");

  const [newUserName, setNewUserName] = useState("");
  const [newUserEmpNum, setNewUserEmpNum] = useState("");
  const [newUserContractHours, setNewUserContractHours] = useState<number>(40);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('tora_theme') as 'light' | 'dark' || 'light';
    }
    return 'light';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    localStorage.setItem('tora_theme', theme);
  }, [theme]);

  useEffect(() => {
    (async () => {
      const savedUserId = localStorage.getItem(STORAGE_KEYS.USER_ID);
    
    // Initialize data if not present
    if (((await (await window.fetch('/.netlify/functions/getUsers')).json()).length === 0)) {
      const initialUsers: User[] = [
        {
          id: 1,
          name: "Administrator",
          email: "admin@tora.com",
          employee_number: "23042304",
          role: 'admin',
          contract_hours_per_week: 40,
          entitlement_weeks: 5.6,
          carry_over_hours: 0,
          balances: {
            [new Date().getFullYear().toString()]: 999,
            [(new Date().getFullYear() + 1).toString()]: 999
          }
        }
      ];
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(initialUsers) });
    } else {
      // Migration for old users
      try {
        const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
        let migrated = false;
        const updatedUsers = users.map(u => {
          if (!u.balances) {
            migrated = true;
            const currentYear = new Date().getFullYear();
            return {
              ...u,
              balances: {
                [currentYear.toString()]: (u as any).current_year_bank || (u.contract_hours_per_week * u.entitlement_weeks),
                [(currentYear + 1).toString()]: u.contract_hours_per_week * u.entitlement_weeks
              }
            };
          }
          return u;
        });
        if (migrated) {
          await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
        }
      } catch (e) {
        console.error("Migration error:", e);
      }
    }
    
    if (false) {
      await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify([]) });
    }

    setBankHolidays(DEFAULT_BANK_HOLIDAYS);

    if (savedUserId) {
        await fetchData(parseInt(savedUserId));
      } else {
        setLoading(false);
      }
    })();
  }, []);

  const fetchData = async (userId: number) => {
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const allRequests: LeaveRequest[] = (await (await window.fetch('/.netlify/functions/getRequests')).json());
      
      const userData = users.find(u => u.id === userId);
      
      if (userData) {
        setUser(userData);
        setUserName(userData.name || "");
        setEmployeeNumber(userData.employee_number || "");
        
        if (userData.role === 'admin' || userData.role === 'manager') {
          setRequests(allRequests);
          setAllUsers(users);
        } else {
          setRequests(allRequests.filter(r => r.user_id === userId));
        }
        
        localStorage.setItem(STORAGE_KEYS.USER_ID, userId.toString());
      } else {
        setUser(null);
        localStorage.removeItem(STORAGE_KEYS.USER_ID);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (targetUserId: number) => {
    if (!user || user.role !== 'admin') return;
    
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const requests: LeaveRequest[] = (await (await window.fetch('/.netlify/functions/getRequests')).json());
      
      const updatedUsers = users.filter(u => u.id !== targetUserId);
      const updatedRequests = requests.filter(r => r.user_id !== targetUserId);
      
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify(updatedRequests) });
      
      setConfirmDeleteId(null);
      fetchData(user.id);
    } catch (error) {
      console.error("Error deleting user:", error);
      setError("Failed to delete user.");
    }
  };

  const handleUpdateUserRole = async (targetUserId: number, newRole: string) => {
    if (!user || user.role !== 'admin') return;
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const updatedUsers = users.map(u => 
        u.id === targetUserId ? { ...u, role: newRole as any } : u
      );
      
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      fetchData(user.id);
    } catch (error) {
      console.error("Error updating user role:", error);
      setError("Failed to update user role.");
    }
  };

  const handleAddUser = async () => {
    if (!user || user.role !== 'admin') return;
    if (!newUserName || !newUserEmpNum) {
      setError("Name and Employee Number are required.");
      return;
    }
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      
      if (users.some(u => u.employee_number === newUserEmpNum)) {
        setError("Employee number already exists.");
        return;
      }

      const newUser: User = {
        id: Date.now(),
        name: newUserName,
        email: `${newUserEmpNum}@tora.com`,
        employee_number: newUserEmpNum,
        role: 'employee',
        contract_hours_per_week: newUserContractHours,
        entitlement_weeks: 5.6,
        carry_over_hours: 0,
        balances: {
          [new Date().getFullYear().toString()]: newUserContractHours * 5.6,
          [(new Date().getFullYear() + 1).toString()]: newUserContractHours * 5.6
        }
      };
      
      const updatedUsers = [...users, newUser];
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      
      setNewUserName("");
      setNewUserEmpNum("");
      fetchData(user.id);
    } catch (error) {
      console.error("Error adding user:", error);
      setError("Failed to add user.");
    }
  };

  const handleLogin = async () => {
    if (!userName || !employeeNumber) return;
    setLoading(true);
    setError(null);
    
    try {
      // Special Administrator Login bypass if no users exist or for root admin
      if (userName === "admin" && employeeNumber === "23042304") {
        const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
        let admin = users.find(u => u.employee_number === "23042304");
        if (!admin) {
           // Should have been initialized in useEffect, but just in case
           admin = {
            id: 1,
            name: "Administrator",
            email: "admin@tora.com",
            employee_number: "23042304",
            role: 'admin',
            contract_hours_per_week: 40,
            entitlement_weeks: 5.6,
            carry_over_hours: 0,
            balances: {
              [new Date().getFullYear().toString()]: 999,
              [(new Date().getFullYear() + 1).toString()]: 999
            }
          };
          users.push(admin);
          await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(users) });
        }
        fetchData(admin.id);
        return;
      }

      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const foundUser = users.find(u => u.employee_number === employeeNumber && u.name.toLowerCase() === userName.toLowerCase());
      
      if (foundUser) {
        fetchData(foundUser.id);
      } else {
        setError("Incorrect user details. Access denied.");
      }
    } catch (error) {
      console.error("Login error:", error);
      setError("An error occurred during login.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setUserName("");
    setEmployeeNumber("");
    setRequests([]);
    localStorage.removeItem("tora_user_id");
  };

  const getRequestHoursByYear = (request: LeaveRequest, contractHours: number) => {
    try {
      const start = parseISO(request.start_date);
      const end = parseISO(request.end_date);
      const interval = eachDayOfInterval({ start, end });
      const dailyHours = contractHours / 5;
      const hoursByYear: { [year: string]: number } = {};

      interval.forEach((day, index) => {
        const isClosed = isClosedDay(day);
        const isHolidayDay = (index % 7) < 5;
        const year = day.getFullYear().toString();

        if (!isClosed && isHolidayDay) {
          hoursByYear[year] = (hoursByYear[year] || 0) + dailyHours;
        }
      });
      return hoursByYear;
    } catch (e) {
      console.error("Error calculating request hours by year:", e);
      return {};
    }
  };

  const calculation = useMemo(() => {
    if (!selectedRange?.from || !selectedRange?.to || !user) return null;
    
    const interval = eachDayOfInterval({
      start: selectedRange.from,
      end: selectedRange.to
    });

    const dailyHours = user.contract_hours_per_week / 5;
    
    let holidayDays = 0;
    let daysOff = 0;
    let bhDays = 0;
    let totalHours = 0;
    const hoursByYear: { [year: string]: number } = {};

    interval.forEach((day, index) => {
      const isClosed = isClosedDay(day);
      const isHolidayDay = (index % 7) < 5;
      const year = day.getFullYear().toString();

      if (isClosed) {
        // Closed days are always 0 hours
      } else if (isHolidayDay) {
        holidayDays++;
        const h = user.contract_hours_per_week / 5;
        hoursByYear[year] = (hoursByYear[year] || 0) + h;
        totalHours += h;
      } else {
        // These are the 2 "days off" in every 7 days
        daysOff++;
      }
    });

    return { 
      holidayDays, 
      daysOff, 
      bhDays, 
      totalHours: isUnpaid ? 0 : totalHours,
      hoursByYear: isUnpaid ? {} : hoursByYear
    };
  }, [selectedRange, user, bankHolidays, isUnpaid]);

  const handleSubmit = async () => {
    if (!selectedRange?.from || !selectedRange?.to || !user || !calculation) return;

    // Lead time validation: 4 weeks
    const minDate = addWeeks(startOfDay(new Date()), 4);
    if (isBefore(selectedRange.from, minDate)) {
      setError("Holidays must be booked at least 4 weeks in advance.");
      return;
    }

    if (!isUnpaid) {
      for (const [year, hours] of Object.entries(calculation.hoursByYear)) {
        const balance = user.balances[year] || 0;
        if (balance < hours) {
          setError(`Insufficient holiday balance for ${year}.`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const requests: LeaveRequest[] = (await (await window.fetch('/.netlify/functions/getRequests')).json());
      
      const newRequest: LeaveRequest = {
        id: Date.now(),
        user_id: user.id,
        user_name: user.name,
        user_employee_number: user.employee_number,
        start_date: format(selectedRange.from, 'yyyy-MM-dd'),
        end_date: format(selectedRange.to, 'yyyy-MM-dd'),
        type: isUnpaid ? 'unpaid' : 'holiday',
        status: 'pending',
        total_hours: calculation.totalHours,
        reason: reason,
        created_at: new Date().toISOString()
      };
      
      const updatedRequests = [newRequest, ...requests];
      await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify(updatedRequests) });
      
      // Deduct balance immediately if holiday
      if (!isUnpaid) {
        const updatedUsers = users.map(u => {
          if (u.id === user.id) {
            const newBalances = { ...u.balances };
            for (const [year, hours] of Object.entries(calculation.hoursByYear)) {
              newBalances[year] = (newBalances[year] || 0) - hours;
            }
            return { ...u, balances: newBalances };
          }
          return u;
        });
        await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      }

      setSelectedRange(undefined);
      setReason("");
      fetchData(user.id);
    } catch (error) {
      console.error("Error submitting request:", error);
      setError("Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: number, status: string) => {
    if (!user) return;
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const requests: LeaveRequest[] = (await (await window.fetch('/.netlify/functions/getRequests')).json());
      
      const request = requests.find(r => r.id === id);
      if (!request) return;

      const targetUser = users.find(u => u.id === request.user_id);
      if (!targetUser) return;

      // Handle balance refund/deduction if status changes from/to declined
      let updatedUsers = [...users];
      if (request.type === 'holiday') {
        const isCurrentlyActive = request.status === 'pending' || request.status === 'approved';
        const willBeActive = status === 'pending' || status === 'approved';

        const requestHoursByYear = getRequestHoursByYear(request, targetUser.contract_hours_per_week);

        if (isCurrentlyActive && status === 'declined') {
          // Refund
          updatedUsers = users.map(u => {
            if (u.id === request.user_id) {
              const newBalances = { ...u.balances };
              for (const [year, hours] of Object.entries(requestHoursByYear)) {
                newBalances[year] = (newBalances[year] || 0) + hours;
              }
              return { ...u, balances: newBalances };
            }
            return u;
          });
        } else if (request.status === 'declined' && willBeActive) {
          // Re-deduct
          updatedUsers = users.map(u => {
            if (u.id === request.user_id) {
              const newBalances = { ...u.balances };
              for (const [year, hours] of Object.entries(requestHoursByYear)) {
                newBalances[year] = (newBalances[year] || 0) - hours;
              }
              return { ...u, balances: newBalances };
            }
            return u;
          });
        }
      }

      const updatedRequests = requests.map(r => 
        r.id === id ? { ...r, status: status as any } : r
      );
      
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify(updatedRequests) });
      
      fetchData(user.id);
    } catch (error) {
      console.error("Error updating status:", error);
      setError("Failed to update request status.");
    }
  };

  const handleCancel = async (id: number) => {
    if (confirmCancelId !== id) {
      setConfirmCancelId(id);
      setTimeout(() => {
        setConfirmCancelId(currentId => currentId === id ? null : currentId);
      }, 3000);
      return;
    }

    setConfirmCancelId(null);
    setCancellingId(id);
    
    try {
      const users: User[] = (await (await window.fetch('/.netlify/functions/getUsers')).json());
      const requests: LeaveRequest[] = (await (await window.fetch('/.netlify/functions/getRequests')).json());
      
      const request = requests.find(r => r.id === id);
      if (!request) return;

      const targetUser = users.find(u => u.id === request.user_id);
      if (!targetUser) return;

      // Refund balance if not declined
      let updatedUsers = [...users];
      if (request.type === 'holiday' && request.status !== 'declined') {
        const requestHoursByYear = getRequestHoursByYear(request, targetUser.contract_hours_per_week);
        updatedUsers = users.map(u => {
          if (u.id === request.user_id) {
            const newBalances = { ...u.balances };
            for (const [year, hours] of Object.entries(requestHoursByYear)) {
              newBalances[year] = (newBalances[year] || 0) + hours;
            }
            return { ...u, balances: newBalances };
          }
          return u;
        });
      }

      const updatedRequests = requests.filter(r => r.id !== id);
      
      await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify(updatedUsers) });
      await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify(updatedRequests) });
      
      fetchData(user!.id);
    } catch (error) {
      console.error("Error removing request:", error);
      setError("An error occurred while removing the request.");
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-6 transition-colors duration-300">
        <ToraLogo className="w-20 h-20 animate-pulse" />
        <div className="animate-pulse text-tora-blue font-sans font-bold text-xl tracking-widest uppercase">Loading TORA...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans p-4 flex items-center justify-center transition-colors duration-300">
        <div className="max-w-md w-full space-y-8 bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-2xl border-t-8 border-tora-blue relative overflow-hidden">
          <div className="absolute top-4 right-4">
            <button 
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            >
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>
          </div>

          <div className="text-center space-y-4">
            <div className="mx-auto flex justify-center">
              <ToraLogo className="w-24 h-24 drop-shadow-xl" />
            </div>
            <p className="text-slate-500 dark:text-slate-400 font-medium">Manage your time off with precision</p>
          </div>

          <div className="space-y-6">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Full Name</label>
                <input 
                  type="text" 
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-tora-blue/20 focus:border-tora-blue dark:text-white transition-all"
                  placeholder="Enter your name"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Employee Number</label>
                <input 
                  type="text" 
                  value={employeeNumber}
                  onChange={(e) => setEmployeeNumber(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-tora-blue/20 focus:border-tora-blue dark:text-white transition-all"
                  placeholder="Enter employee number"
                />
              </div>
            </div>

            <button 
              onClick={handleLogin}
              className="w-full bg-tora-blue text-white py-4 rounded-xl font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-lg shadow-tora-blue/20 active:scale-[0.98]"
            >
              Enter Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans p-4 md:p-8 transition-colors duration-300">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-3xl shadow-xl border-b-4 border-tora-orange transition-all">
          <div className="flex items-center gap-4 sm:gap-6">
            <div className="bg-transparent p-2 rounded-2xl shrink-0 flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 overflow-hidden">
              <ToraLogo className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <p className="text-slate-500 dark:text-slate-400 font-medium text-xs sm:text-sm mt-0.5 truncate">Welcome back, {user.name}</p>
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-8 bg-slate-50 dark:bg-slate-800/50 p-3 sm:p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                className="p-2.5 rounded-xl bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm border border-slate-200 dark:border-slate-700"
                title="Toggle Theme"
              >
                {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </button>
              {user.role !== 'admin' && (
                <div className="flex flex-col sm:flex-row items-center gap-4 px-2">
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    {[new Date().getFullYear(), new Date().getFullYear() + 1].map(yr => (
                      <button
                        key={yr}
                        onClick={() => setSelectedYear(yr)}
                        className={cn(
                          "px-3 py-1 rounded-lg text-[10px] font-bold transition-all",
                          selectedYear === yr 
                            ? "bg-tora-blue text-white shadow-sm" 
                            : "text-slate-400 hover:text-tora-blue"
                        )}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[9px] sm:text-[10px] uppercase tracking-widest text-tora-blue font-bold opacity-70">Balance ({selectedYear})</p>
                    <p className="text-2xl sm:text-3xl font-black text-tora-blue tracking-tight">
                      {Math.floor((user.balances[selectedYear.toString()] || 0) / (user.contract_hours_per_week / 5))}
                      <span className="text-xs ml-1 font-medium text-slate-400 dark:text-slate-500">days</span>
                    </p>
                  </div>
                </div>
              )}
            </div>
            <button 
              onClick={handleLogout}
              className="bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 p-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 dark:hover:text-red-400 transition-all shadow-sm border border-slate-200 dark:border-slate-700"
              title="Sign Out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="mb-6 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                <span className="text-sm font-medium">{error}</span>
              </div>
              <button onClick={() => setError(null)} className="text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400">
                <XCircle className="w-5 h-5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Admin: User Management */}
        {user.role === 'admin' && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-tora-blue/10 rounded-xl">
                <Shield className="w-5 h-5 text-tora-blue" />
              </div>
              <h3 className="text-xl font-bold text-tora-blue">User Management</h3>
            </div>

            {/* Add User Form */}
            <div className="mb-8 p-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700">
              <h4 className="text-sm font-bold text-tora-blue uppercase tracking-widest mb-4">Add New Staff Member</h4>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Full Name</label>
                  <input 
                    type="text" 
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tora-blue/20 dark:text-white"
                    placeholder="John Doe"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Employee Number</label>
                  <input 
                    type="text" 
                    value={newUserEmpNum}
                    onChange={(e) => setNewUserEmpNum(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tora-blue/20 dark:text-white"
                    placeholder="80012345"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Contract Hours</label>
                  <select 
                    value={newUserContractHours}
                    onChange={(e) => setNewUserContractHours(Number(e.target.value))}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tora-blue/20 dark:text-white"
                  >
                    {[10, 15, 20, 25, 30, 35, 40, 45, 48].map(h => (
                      <option key={h} value={h}>{h} hours</option>
                    ))}
                  </select>
                </div>
              </div>
              <button 
                onClick={handleAddUser}
                className="mt-4 w-full sm:w-auto bg-tora-blue text-white px-8 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-md shadow-tora-blue/20"
              >
                Add User
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50 dark:bg-slate-800/50">
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Name</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Emp #</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Contract</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Balances</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Role</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allUsers.map(u => (
                    <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-6 py-4 text-sm font-bold text-tora-blue">{u.name}</td>
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 font-mono">
                        {u.role === 'admin' ? '••••••••' : u.employee_number}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 font-mono">
                        {u.contract_hours_per_week}h
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          {u.role === 'admin' ? (
                            <span className="text-[10px] font-mono text-slate-400 italic">N/A</span>
                          ) : (
                            Object.entries(u.balances || {}).map(([yr, bal]) => (
                              <span key={yr} className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {yr}: <span className="font-bold text-tora-blue">{bal.toFixed(1)}h</span>
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full border",
                          u.role === 'admin' ? "bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-100 dark:border-purple-800" :
                          u.role === 'manager' ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800" :
                          "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-100 dark:border-slate-700"
                        )}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {u.role === 'employee' ? (
                            <button 
                              onClick={() => handleUpdateUserRole(u.id, 'manager')}
                              className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              Promote
                            </button>
                          ) : u.role === 'manager' ? (
                            <button 
                              onClick={() => handleUpdateUserRole(u.id, 'employee')}
                              className="text-[10px] font-bold uppercase tracking-widest text-tora-blue hover:underline"
                            >
                              Demote
                            </button>
                          ) : null}
                          {u.role !== 'admin' && (
                            confirmDeleteId === u.id ? (
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => handleDeleteUser(u.id)}
                                  className="text-[10px] font-bold uppercase tracking-widest text-red-600 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded hover:bg-red-100 dark:hover:bg-red-900/40"
                                >
                                  Confirm
                                </button>
                                <button 
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 hover:underline"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button 
                                onClick={() => setConfirmDeleteId(u.id)}
                                className="text-[10px] font-bold uppercase tracking-widest text-red-500 hover:underline"
                              >
                                Delete
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Manager/Admin: Team Requests */}
        {(user.role === 'manager' || user.role === 'admin') && (
          <>
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-tora-blue/10 rounded-xl">
                <LayoutDashboard className="w-5 h-5 text-tora-blue" />
              </div>
              <h3 className="text-xl font-bold text-tora-blue">Team Requests</h3>
            </div>
            <div className="space-y-4">
              {requests.filter(r => r.status === 'pending' && r.user_id !== user.id).map(req => (
                <div key={req.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-tora-blue">{req.user_name}</p>
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">#{req.user_employee_number}</span>
                    </div>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {format(parseISO(req.start_date), 'MMM d')} — {format(parseISO(req.end_date), 'MMM d')} ({req.total_hours.toFixed(1)}h {req.type})
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                      <Clock className="w-3 h-3" />
                      <span>Submitted: {format(parseISO(req.created_at), 'MMM d, yyyy HH:mm')}</span>
                    </div>
                    {req.reason && (
                      <p className="text-[11px] italic text-slate-500 dark:text-slate-500 bg-slate-100 dark:bg-slate-900/50 p-2 rounded-lg mt-2 border-l-2 border-tora-blue">
                        "{req.reason}"
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => handleStatusChange(req.id, 'approved')}
                      className="px-4 py-2 bg-tora-emerald text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-sm"
                    >
                      Approve
                    </button>
                    <button 
                      onClick={() => handleStatusChange(req.id, 'declined')}
                      className="px-4 py-2 bg-tora-red text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-sm"
                    >
                      Deny
                    </button>
                  </div>
                </div>
              ))}
              {requests.filter(r => r.status === 'pending' && r.user_id !== user.id).length === 0 && (
                <p className="text-center py-4 text-slate-400 dark:text-slate-600 text-sm font-medium">No pending team requests.</p>
              )}
            </div>
          </div>

          {/* Manager/Admin: All Team Activity */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-xl border border-slate-200 dark:border-slate-800 mt-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-tora-blue/10 rounded-xl">
                <Clock className="w-5 h-5 text-tora-blue" />
              </div>
              <h3 className="text-xl font-bold text-tora-blue">Recent Team Activity</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50 dark:bg-slate-800/50">
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Staff</th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Dates</th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Type</th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Status</th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-tora-blue opacity-70">Submitted At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {requests.filter(r => r.user_id !== user.id).slice(0, 10).map(req => (
                    <tr key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3">
                        <p className="text-xs font-bold text-tora-blue">{req.user_name}</p>
                        <p className="text-[9px] text-slate-400 font-mono">#{req.user_employee_number}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {format(parseISO(req.start_date), 'MMM d')} - {format(parseISO(req.end_date), 'MMM d')}
                      </td>
                      <td className="px-4 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {req.type}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn(
                          "text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border",
                          req.status === 'approved' ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800" :
                          req.status === 'declined' ? "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800" :
                          "bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-800"
                        )}>
                          {req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                        {format(parseISO(req.created_at), 'MMM d, HH:mm')}
                      </td>
                    </tr>
                  ))}
                  {requests.filter(r => r.user_id !== user.id).length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400 dark:text-slate-600 text-sm font-medium italic">
                        No team activity recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </>
        )}

        {user.role !== 'admin' && (
          <div className="grid grid-cols-1 gap-8">
            {/* Booking Section */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-xl border border-slate-200 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-tora-blue/10 rounded-xl">
                    <CalendarIcon className="w-5 h-5 text-tora-blue" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-tora-blue">Book Time Off</h2>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl w-fit">
                  <button 
                    onClick={() => setIsUnpaid(false)}
                    className={cn(
                      "px-4 sm:px-6 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all",
                      !isUnpaid ? "bg-tora-blue text-white shadow-md" : "text-tora-blue dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                    )}
                  >
                    Holiday
                  </button>
                  <button 
                    onClick={() => setIsUnpaid(true)}
                    className={cn(
                      "px-4 sm:px-6 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all",
                      isUnpaid ? "bg-tora-blue text-white shadow-md" : "text-tora-blue dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                    )}
                  >
                    Unpaid
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
                <div className="calendar-container bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex justify-center">
                  <DayPicker
                    mode="range"
                    selected={selectedRange}
                    onSelect={setSelectedRange}
                    numberOfMonths={1}
                    defaultMonth={addMonths(new Date(), 1)}
                    startMonth={startOfYear(new Date())}
                    disabled={[
                      { before: addWeeks(startOfDay(new Date()), 4) },
                      (date: Date) => {
                        const year = date.getFullYear().toString();
                        const balance = user.balances[year] || 0;
                        return balance <= 0;
                      },
                      ...bookedDates
                    ]}
                    className="m-0"
                    modifiers={{
                      bankHoliday: (date) => {
                        return !isClosedDay(date) && bankHolidays.some(bh => isSameDay(parseISO(bh.date), date));
                      },
                      closed: (date) => isClosedDay(date),
                      booked: (date) => bookedDates.some(bd => isSameDay(bd, date))
                    }}
                    modifiersClassNames={{
                      bankHoliday: "rdp-day_bankHoliday",
                      closed: "rdp-day_closed",
                      booked: "rdp-day_booked"
                    }}
                  />
                </div>

                <div className="flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <label className="text-[10px] uppercase tracking-widest text-tora-blue font-bold px-1 opacity-70">Reason for Request (Optional)</label>
                    <input 
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value.slice(0, 30))}
                      maxLength={30}
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-tora-blue/20 dark:text-white transition-all"
                    />
                  </div>

                  <AnimatePresence mode="wait">
                    {calculation ? (
                      <motion.div 
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="space-y-6 p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-tora-blue/10"
                      >
                        <div className="flex items-start gap-4">
                          <div className="bg-tora-blue/10 p-2 rounded-xl">
                            <Info className="w-5 h-5 text-tora-blue" />
                          </div>
                          <div className="space-y-3">
                            <p className="text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                              Booking <span className="text-tora-blue font-bold">{calculation.holidayDays} {isUnpaid ? 'unpaid' : 'holiday'} days</span> 
                              {!isUnpaid && <span className="text-tora-blue font-bold"> ({calculation.totalHours.toFixed(1)} hours)</span>}
                              {calculation.daysOff > 0 && <span> + <span className="font-bold text-slate-500 dark:text-slate-400">{calculation.daysOff} days off</span></span>}.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <span className="px-2 py-1 bg-white dark:bg-slate-800 rounded-lg text-[10px] font-bold text-tora-blue uppercase border border-slate-200 dark:border-slate-700">5-in-7 Policy</span>
                            </div>
                          </div>
                        </div>
                        
                        <button
                          onClick={handleSubmit}
                          disabled={submitting}
                          className="w-full bg-tora-blue text-white py-4 rounded-2xl font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-lg shadow-tora-blue/20 flex items-center justify-center gap-3 disabled:opacity-50 active:scale-[0.98]"
                        >
                          {submitting ? "Processing..." : "Submit Request"}
                          {!submitting && <Plus className="w-5 h-5" />}
                        </button>
                      </motion.div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl bg-slate-50/50 dark:bg-slate-800/20">
                        <CalendarIcon className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-4" />
                        <p className="text-slate-400 dark:text-slate-600 font-medium">Select a date range on the calendar to begin your request.</p>
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* My Requests List - REINTEGRATED */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-tora-blue/10 rounded-xl">
                    <FileText className="w-5 h-5 text-tora-blue" />
                  </div>
                  <h3 className="text-xl font-bold text-tora-blue">My Requests</h3>
                </div>
                <span className="bg-tora-blue/10 text-tora-blue px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  {requests.filter(r => r.user_id === user.id).length} Total
                </span>
              </div>
              
              <div className="space-y-4">
                {requests.filter(r => r.user_id === user.id).map((req) => (
                  <div 
                    key={req.id} 
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider",
                          req.status === 'approved' ? "bg-tora-emerald text-white" :
                          req.status === 'declined' ? "bg-tora-red text-white" :
                          "bg-tora-orange text-white"
                        )}>
                          {req.status}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold font-mono">
                          {format(parseISO(req.created_at), 'MMM d, HH:mm')}
                        </span>
                      </div>
                      <p className="font-bold text-tora-blue">
                        {format(parseISO(req.start_date), 'MMM d')} — {format(parseISO(req.end_date), 'MMM d')}
                      </p>
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {req.type} • {req.total_hours.toFixed(1)} hours
                      </p>
                      {req.reason && (
                        <p className="text-[10px] italic text-slate-500 dark:text-slate-500 mt-1 line-clamp-1">"{req.reason}"</p>
                      )}
                    </div>
                    
                    <button 
                      onClick={() => handleCancel(req.id)}
                      disabled={cancellingId === req.id}
                      className={cn(
                        "px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all shadow-sm disabled:opacity-50",
                        confirmCancelId === req.id 
                          ? "bg-tora-red text-white border-tora-red" 
                          : "bg-white dark:bg-slate-800 text-tora-red border border-slate-200 dark:border-slate-700 hover:bg-tora-red hover:text-white"
                      )}
                    >
                      {cancellingId === req.id ? "Removing..." : confirmCancelId === req.id ? "Confirm?" : "Cancel"}
                    </button>
                  </div>
                ))}
                
                {requests.length === 0 && (
                  <div className="text-center py-8 bg-slate-50/50 dark:bg-slate-800/20 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                    <p className="text-slate-400 dark:text-slate-600 font-bold uppercase tracking-widest text-[10px]">No requests found.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
