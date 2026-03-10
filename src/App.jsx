import emailjs from '@emailjs/browser';
import { useState, useEffect } from "react";
import { auth, db } from "./firebase"; 
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from "firebase/auth";
import { collection, addDoc, getDocs, updateDoc, doc, deleteDoc, query, where } from "firebase/firestore";

export default function App() {
  const [step, setStep] = useState("auth"); 
  const [user, setUser] = useState(null); 
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedServices, setSelectedServices] = useState([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [selectedDate, setSelectedDate] = useState(""); 
  const [appointments, setAppointments] = useState([]); 
  const [myAppointments, setMyAppointments] = useState([]); 
  const [bookedSlots, setBookedSlots] = useState([]); 
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true); // Yükleme durumu eklendi

  const ADMIN_EMAIL = "erenmihoglu42@gmail.com";
  const EMAILJS_SERVICE_ID = "selammm";
  const EMAILJS_TEMPLATE_ID = "template_hihj9fv";
  const EMAILJS_PUBLIC_KEY = "T-3oXMOvmhfD-kEO2";

  const servicesData = {
    "Saç Hizmetleri": [
      { name: "Saç Kesimi", price: 700 },
      { name: "Sakal Tıraşı", price: 350 },
      { name: "Saç + Sakal", price: 900 },
      { name: "Fön & Şekillendirme", price: 200 }
    ],
    "Bakım & Estetik": [
      { name: "Cilt Bakımı (Full)", price: 1200 },
      { name: "Manikür", price: 500 },
      { name: "Kaş Tasarımı", price: 300 }
    ]
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setIsLoading(true);
      if (currentUser) {
        setUser(currentUser);
        if (currentUser.email === ADMIN_EMAIL) {
          await fetchAppointments();
          setStep("admin");
        } else {
          setStep("services");
        }
      } else {
        setUser(null);
        setStep("auth");
      }
      setIsLoading(false);
    });
    return () => unsub();
  }, []);

  const fetchBookedSlots = async (dateString) => {
    try {
      const q = query(collection(db, "randevular"), where("tarih", "==", dateString), where("durum", "==", "Onaylandı"));
      const querySnapshot = await getDocs(q);
      const booked = querySnapshot.docs.map(doc => doc.data().saat);
      setBookedSlots(booked);
    } catch (e) { console.error(e); }
  };

  const fetchMyAppointments = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const q = query(collection(db, "randevular"), where("email", "==", user.email));
      const querySnapshot = await getDocs(q);
      const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMyAppointments(data.sort((a, b) => (b.olusturmaTarihi?.seconds || 0) - (a.olusturmaTarihi?.seconds || 0)));
      setStep("my_bookings");
    } catch (e) { console.error(e); }
    setIsLoading(false);
  };

  useEffect(() => { if (selectedDate) fetchBookedSlots(selectedDate); }, [selectedDate]);

  const sendEmailNotification = (userEmail, date, time) => {
    const params = { to_email: userEmail, date, time, reply_to: ADMIN_EMAIL };
    emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, params, EMAILJS_PUBLIC_KEY);
  };

  const handleEmailAuth = async () => {
    if(!email || !password) return setError("Lütfen tüm alanları doldurun.");
    setError("");
    setIsLoading(true);
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      if (isRegister) await createUserWithEmailAndPassword(auth, email, password);
      else await signInWithEmailAndPassword(auth, email, password);
    } catch (err) { 
      setError("İşlem başarısız: " + err.message); 
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try { 
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      await signInWithPopup(auth, new GoogleAuthProvider()); 
    } catch (err) { 
      setError("Google hatası."); 
      setIsLoading(false);
    }
  };

  const confirmBooking = async () => {
    setIsLoading(true);
    try {
      await addDoc(collection(db, "randevular"), {
        email: user.email, tarih: selectedDate, saat: selectedTime,
        hizmetler: selectedServices.map(s => s.name),
        toplam: selectedServices.reduce((acc, curr) => acc + curr.price, 0),
        durum: "Beklemede", olusturmaTarihi: new Date()
      });
      setIsLoading(false);
      setStep("success");
      setTimeout(() => { 
        setSelectedServices([]);
        setSelectedTime("");
        setSelectedDate("");
        setStep("services"); 
      }, 4000);
    } catch (e) { 
      alert("Hata: " + e.message); 
      setIsLoading(false);
    }
  };

  const fetchAppointments = async () => {
    const querySnapshot = await getDocs(collection(db, "randevular"));
    const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    setAppointments(data.sort((a, b) => (b.olusturmaTarihi?.seconds || 0) - (a.olusturmaTarihi?.seconds || 0)));
  };

  const approveBooking = async (res) => {
    setIsLoading(true);
    try {
      const docRef = doc(db, "randevular", res.id);
      await updateDoc(docRef, { durum: "Onaylandı" });
      sendEmailNotification(res.email, res.tarih, res.saat);
      await fetchAppointments();
    } catch (e) { alert("Onay hatası: " + e.message); }
    setIsLoading(false);
  };

  const generateDates = () => {
    const dates = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      dates.push({
        full: d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        dayName: d.toLocaleDateString('tr-TR', { weekday: 'short' }),
        dayNum: d.getDate()
      });
    }
    return dates;
  };

  const allSlots = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"];

  return (
    <div style={styles.container}>
      <style>{`
        .hover-btn { transition: all 0.3s ease; cursor: pointer; border: none; }
        .hover-btn:hover:not(:disabled) { transform: translateY(-3px); filter: brightness(1.1); }
        .input-field { background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.1); padding: 15px; border-radius: 12px; color: white; width: 100%; margin-bottom: 12px; outline: none; }
        ::-webkit-scrollbar { display: none; }
        .loader { width: 48px; height: 48px; border: 5px solid #FFF; border-bottom-color: #55efc4; border-radius: 50%; display: inline-block; box-sizing: border-box; animation: rotation 1s linear infinite; }
        @keyframes rotation { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        .success-animation { margin: 20px auto; }
        .checkmark { width: 80px; height: 80px; border-radius: 50%; display: block; stroke-width: 2; stroke: #55efc4; stroke-miterlimit: 10; box-shadow: inset 0px 0px 0px #55efc4; animation: fill .4s ease-in-out .4s forwards, scale .3s ease-in-out .9s both; }
        .checkmark__check { transform-origin: 50% 50%; stroke-dasharray: 48; stroke-dashoffset: 48; animation: stroke .3s cubic-bezier(0.65, 0, 0.45, 1) .8s forwards; }
        @keyframes stroke { 100% { stroke-dashoffset: 0; } }
        @keyframes scale { 0%, 100% { transform: none; } 50% { transform: scale3d(1.1, 1.1, 1); } }
        @keyframes fill { 100% { box-shadow: inset 0px 0px 0px 40px rgba(85, 239, 196, 0.1); } }
        .checkbox-container { display: flex; align-items: center; gap: 8px; margin-bottom: 15px; color: white; font-size: 13px; cursor: pointer; }
        .custom-scroll { scrollbar-width: none; -ms-overflow-style: none; }
      `}</style>

      <h1 style={styles.mainTitle}>ARENLY</h1>

      <div style={styles.card}>
        {isLoading ? (
          <div style={{display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%'}}>
            <span className="loader"></span>
            <p style={{color:'white', marginTop:'15px', fontSize:'14px', opacity:0.6}}>Yükleniyor...</p>
          </div>
        ) : (
          <>
            {["slots", "summary", "my_bookings"].includes(step) && (
              <button onClick={() => setStep(step === "summary" ? "slots" : "services")} style={styles.backButton}>← Geri</button>
            )}

            {step === "auth" && (
              <div style={styles.inner}>
                <h2 style={styles.cardTitle}>{isRegister ? "Hesap Oluştur" : "Giriş Yap"}</h2>
                <input type="email" placeholder="E-posta" className="input-field" onChange={(e) => setEmail(e.target.value)} />
                <input type="password" placeholder="Şifre" className="input-field" onChange={(e) => setPassword(e.target.value)} />
                <label className="checkbox-container">
                  <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} /> Beni Hatırla
                </label>
                {error && <div style={{color:'#ff7675', fontSize:'12px', textAlign:'center', marginBottom: '10px'}}>{error}</div>}
                <button className="hover-btn" style={styles.primaryBtn} onClick={handleEmailAuth}>{isRegister ? "Kayıt Ol" : "Giriş Yap"}</button>
                <p onClick={() => setIsRegister(!isRegister)} style={{color: '#55efc4', cursor: 'pointer', textAlign: 'center', marginTop:'15px', fontSize:'14px'}}>
                  {isRegister ? "Zaten hesabın var mı? Giriş Yap" : "Hesabın yok mu? Kaydol"}
                </p>
                <button className="hover-btn" style={styles.googleBtn} onClick={handleGoogleLogin}>
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width="18" alt="G" /> Google ile devam et
                </button>
              </div>
            )}

            {step === "services" && (
              <div style={styles.inner}>
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'10px'}}>
                  <button onClick={fetchMyAppointments} style={{background:'rgba(85, 239, 196, 0.1)', border:'1px solid #55efc4', color:'#55efc4', padding:'5px 10px', borderRadius:'8px', fontSize:'11px', cursor:'pointer', fontWeight:'bold'}}>📅 Randevularım</button>
                  <button onClick={() => signOut(auth)} style={{background:'none', border:'none', color:'#ff7675', cursor:'pointer', fontSize:'12px', fontWeight:'bold'}}>Oturumu Kapat</button>
                </div>
                <h3 style={styles.cardTitle}>Hizmet Seçimi</h3>
                <div className="custom-scroll" style={{overflowY: "auto", flex: 1, paddingRight: '5px'}}>
                   {Object.entries(servicesData).map(([category, items]) => (
                    <div key={category}>
                      <h4 style={styles.categoryHeader}>{category}</h4>
                      {items.map(s => {
                        const isSelected = selectedServices.find(x => x.name === s.name);
                        return (
                          <div key={s.name} onClick={() => isSelected ? setSelectedServices(selectedServices.filter(x => x.name !== s.name)) : setSelectedServices([...selectedServices, s])}
                            style={{...styles.serviceCard, border: isSelected ? "2px solid #55efc4" : "1px solid rgba(255,255,255,0.1)", background: isSelected ? "rgba(85, 239, 196, 0.15)" : "rgba(255,255,255,0.05)"}}>
                            <div style={{color:'white'}}>{s.name} <br/><small style={{opacity:0.6}}>{s.price} TL</small></div>
                            <div style={{color: isSelected ? '#55efc4' : 'white'}}>{isSelected ? "✓" : "+"}</div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <button className="hover-btn" style={{...styles.primaryBtn, marginTop:'15px'}} onClick={() => selectedServices.length > 0 ? setStep("slots") : alert("Lütfen en az bir hizmet seçin.")}>İleri</button>
              </div>
            )}

            {step === "slots" && (
              <div style={styles.inner}>
                <h3 style={styles.cardTitle}>Zaman Seç</h3>
                <div style={styles.dateStrip}>
                  {generateDates().map(d => (
                    <div key={d.full} onClick={() => setSelectedDate(d.full)} style={{...styles.dateItem, background: selectedDate === d.full ? "#55efc4" : "rgba(255,255,255,0.05)", color: selectedDate === d.full ? "#000" : "#fff"}}>
                      <div style={{fontSize: "10px"}}>{d.dayName}</div>
                      <div style={{fontSize: "18px", fontWeight: "bold"}}>{d.dayNum}</div>
                    </div>
                  ))}
                </div>
                <div className="custom-scroll" style={{display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px", overflowY:'auto'}}>
                  {allSlots.map(slot => {
                    const isBooked = bookedSlots.includes(slot);
                    return (
                      <button key={slot} disabled={isBooked} onClick={() => {setSelectedTime(slot); setStep("summary");}} className="hover-btn" 
                        style={{
                          ...styles.slotGridBtn, 
                          background: isBooked ? "rgba(255, 118, 117, 0.2)" : "rgba(85, 239, 196, 0.15)",
                          border: isBooked ? "1px solid #ff7675" : "1px solid #55efc4",
                          color: isBooked ? "#ff7675" : "#55efc4",
                          cursor: isBooked ? "not-allowed" : "pointer"
                        }}>{slot}</button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === "summary" && (
              <div style={styles.inner}>
                <h2 style={styles.cardTitle}>Randevu Özeti</h2>
                <div style={styles.summaryBox}>
                    <p style={{color: "white", marginBottom:'10px'}}>📅 {selectedDate}</p>
                    <p style={{color: "white", marginBottom:'10px'}}>🕒 Saat: {selectedTime}</p>
                    <div style={{borderTop:'1px solid rgba(255,255,255,0.1)', paddingTop:'10px', marginTop:'10px'}}>
                      {selectedServices.map(s => <div key={s.name} style={{color:'gray', fontSize:'12px'}}>{s.name}</div>)}
                    </div>
                    <h3 style={{color: "#55efc4", marginTop:'15px'}}>{selectedServices.reduce((a,b)=>a+b.price,0)} TL</h3>
                </div>
                <button className="hover-btn" style={{...styles.primaryBtn, background: "#55efc4"}} onClick={confirmBooking}>Randevuyu Onayla</button>
              </div>
            )}

            {step === "my_bookings" && (
              <div style={styles.inner}>
                <h3 style={styles.cardTitle}>Randevularım</h3>
                <div className="custom-scroll" style={{overflowY: "auto", flex: 1}}>
                  {myAppointments.length === 0 ? (
                    <div style={{textAlign:'center', marginTop:'50px', color:'rgba(255,255,255,0.4)'}}>
                       <p>Henüz randevunuz bulunmuyor.</p>
                    </div>
                  ) : (
                    myAppointments.map(res => (
                      <div key={res.id} style={{...styles.adminRow, borderLeft: `4px solid ${res.durum === "Onaylandı" ? "#55efc4" : "#fdcb6e"}`}}>
                        <div style={{color: "white", fontSize: '12px'}}>
                          <div style={{fontWeight:'bold', marginBottom:'4px'}}>{res.tarih} | {res.saat}</div>
                          <div style={{opacity:0.7, fontSize:'10px'}}>{res.hizmetler?.join(", ")}</div>
                          <div style={{marginTop:'5px', color: res.durum === "Onaylandı" ? "#55efc4" : "#fdcb6e", fontWeight:'bold'}}>
                            ● {res.durum}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {step === "success" && (
              <div style={{...styles.inner, textAlign:'center'}}>
                <div className="success-animation">
                  <svg className="checkmark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">
                    <circle className="checkmark__circle" cx="26" cy="26" r="25" fill="none"/>
                    <path className="checkmark__check" fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8"/>
                  </svg>
                </div>
                <h2 style={{color:'white', fontWeight:'800'}}>Randevun Alındı!</h2>
              </div>
            )}

            {step === "admin" && (
              <div style={styles.inner}>
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'15px'}}>
                    <h2 style={{color:'white', margin:0, fontSize:'18px'}}>Yönetim</h2>
                    <button onClick={() => signOut(auth)} style={{color:'#ff7675', background:'none', border:'none', fontWeight:'bold', cursor:'pointer'}}>Çıkış Yap</button>
                </div>
                <div className="custom-scroll" style={{overflowY: "auto", flex: 1}}>
                  {appointments.length === 0 ? (
                    <div style={{textAlign:'center', marginTop:'50px', color:'rgba(255,255,255,0.4)'}}>
                      <div style={{fontSize:'40px', marginBottom:'10px'}}>📅</div>
                      <p>Henüz hiç randevu alınmamış.</p>
                    </div>
                  ) : (
                    appointments.map(res => (
                      <div key={res.id} style={styles.adminRow}>
                        <div style={{color: "white", fontSize: '11px', flex: 1}}>
                          <b style={{color:'#55efc4'}}>{res.email}</b><br/>
                          {res.tarih} | {res.saat}<br/>
                          {res.hizmetler?.join(", ")}
                        </div>
                        <div style={{display: "flex", gap: "5px"}}>
                          {res.durum === "Beklemede" && (
                            <button onClick={() => approveBooking(res)} style={{...styles.adminActionBtn, background: "#55efc4"}}>✓</button>
                          )}
                          <button onClick={() => deleteDoc(doc(db, "randevular", res.id)).then(fetchAppointments)} style={{...styles.adminActionBtn, background: "#ff7675"}}>X</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: { height: "100vh", width: "100vw", display: "flex", justifyContent: "center", alignItems: "center", backgroundImage: "linear-gradient(rgba(0,0,0,0.85), rgba(0,0,0,0.85)), url('https://images.unsplash.com/photo-1585747860715-2ba37e788b70?q=80&w=2074')", backgroundSize: "cover", backgroundPosition: "center", fontFamily: "'Inter', sans-serif" },
  mainTitle: { color: "white", fontSize: "42px", fontWeight: "900", letterSpacing: "8px", position:'absolute', top:'30px' },
  card: { background: "rgba(255, 255, 255, 0.08)", backdropFilter: "blur(25px)", padding: "30px", borderRadius: "35px", width: "90%", maxWidth: "400px", height: "650px", display: "flex", flexDirection: "column", border: "1px solid rgba(255,255,255,0.15)", position:'relative' },
  inner: { display: "flex", flexDirection: "column", height: "100%", justifyContent:'center' },
  cardTitle: { color: "white", fontSize: "24px", fontWeight: "800", marginBottom: "20px", textAlign: "center" },
  primaryBtn: { width:'100%', padding: "16px", background: "#fff", color: "#000", border: "none", borderRadius: "12px", fontWeight: "800" },
  googleBtn: { width:'100%', padding: "12px", background: "rgba(255,255,255,0.1)", color:'white', border: "1px solid rgba(255,255,255,0.2)", borderRadius: "12px", display:'flex', alignItems:'center', justifyContent:'center', gap:'10px', marginTop:'10px', fontSize:'14px' },
  backButton: { position:'absolute', top:'20px', left:'20px', background:'none', border:'none', color:'rgba(255,255,255,0.5)', cursor:'pointer', fontSize:'14px', zIndex: 10 },
  categoryHeader: { color: "#55efc4", fontSize: "10px", letterSpacing: "2px", textTransform: "uppercase", marginBottom: "10px", marginTop:'10px' },
  serviceCard: { display:'flex', justifyContent:'space-between', padding:'12px', borderRadius:'15px', marginBottom:'8px', cursor:'pointer' },
  dateStrip: { display: "flex", overflowX: "auto", gap: "10px", marginBottom: "20px", paddingBottom:'5px' },
  dateItem: { padding: "12px", borderRadius: "15px", textAlign: "center", minWidth: "55px", cursor:'pointer' },
  slotGridBtn: { padding: "12px", border: "none", borderRadius: "10px" },
  summaryBox: { background: "rgba(255,255,255,0.05)", borderRadius: "20px", padding: "20px", marginBottom: "20px", textAlign:'center' },
  adminRow: { background: "rgba(255,255,255,0.05)", padding: "12px", borderRadius: "15px", marginBottom: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" },
  adminActionBtn: { border: "none", borderRadius: "8px", width: "32px", height: "32px", cursor: "pointer", fontWeight: "bold", color:'white' }
};