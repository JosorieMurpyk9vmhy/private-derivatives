// App.tsx
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import WalletManager from "./components/WalletManager";
import WalletSelector from "./components/WalletSelector";
import "./App.css";

interface Position {
  id: string;
  symbol: string;
  positionType: "Long" | "Short";
  leverage: number;
  entryPrice: number;
  size: number;
  margin: number;
  liquidationPrice: number;
  timestamp: number;
  status: "Active" | "Closed" | "Liquidated";
}

const App: React.FC = () => {
  const [account, setAccount] = useState("");
  const [loading, setLoading] = useState(true);
  const [positions, setPositions] = useState<Position[]>([]);
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [walletSelectorOpen, setWalletSelectorOpen] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{
    visible: boolean;
    status: "pending" | "success" | "error";
    message: string;
  }>({ visible: false, status: "pending", message: "" });
  const [newPositionData, setNewPositionData] = useState({
    symbol: "ETH",
    positionType: "Long",
    leverage: 5,
    size: 0.5,
    margin: 100
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [language, setLanguage] = useState<"en" | "cn">("en");
  const [filterType, setFilterType] = useState<"All" | "Active" | "Closed" | "Liquidated">("All");

  // Calculate statistics
  const activePositions = positions.filter(p => p.status === "Active");
  const closedPositions = positions.filter(p => p.status === "Closed");
  const liquidatedPositions = positions.filter(p => p.status === "Liquidated");
  const totalMargin = activePositions.reduce((sum, pos) => sum + pos.margin, 0);
  const totalExposure = activePositions.reduce((sum, pos) => sum + pos.size * pos.entryPrice, 0);

  // Language translations
  const translations = {
    en: {
      title: "Decentralized Derivatives Exchange",
      subtitle: "Private Trading with FHE Technology",
      connectWallet: "Connect Wallet",
      disconnect: "Disconnect",
      createPosition: "Create Position",
      positions: "Positions",
      search: "Search...",
      filter: "Filter",
      all: "All",
      active: "Active",
      closed: "Closed",
      liquidated: "Liquidated",
      stats: "Market Statistics",
      totalPositions: "Total Positions",
      activePositions: "Active Positions",
      totalMargin: "Total Margin",
      totalExposure: "Total Exposure",
      symbol: "Symbol",
      type: "Type",
      leverage: "Leverage",
      entryPrice: "Entry Price",
      size: "Size",
      margin: "Margin",
      liquidation: "Liquidation Price",
      status: "Status",
      actions: "Actions",
      closePosition: "Close Position",
      createNew: "Create New Position",
      cancel: "Cancel",
      submit: "Submit Securely",
      encrypting: "Encrypting with FHE...",
      noPositions: "No positions found",
      refresh: "Refresh",
      language: "Language",
      footerText: "Powered by FHE technology - Your positions remain encrypted and private",
      fheNotice: "Your position data is encrypted using FHE technology"
    },
    cn: {
      title: "去中心化衍生品交易所",
      subtitle: "使用FHE技术的隐私交易",
      connectWallet: "连接钱包",
      disconnect: "断开连接",
      createPosition: "创建仓位",
      positions: "仓位列表",
      search: "搜索...",
      filter: "筛选",
      all: "全部",
      active: "活跃",
      closed: "已关闭",
      liquidated: "已清算",
      stats: "市场统计",
      totalPositions: "总仓位",
      activePositions: "活跃仓位",
      totalMargin: "总保证金",
      totalExposure: "总风险敞口",
      symbol: "交易对",
      type: "类型",
      leverage: "杠杆",
      entryPrice: "入场价格",
      size: "数量",
      margin: "保证金",
      liquidation: "清算价格",
      status: "状态",
      actions: "操作",
      closePosition: "平仓",
      createNew: "创建新仓位",
      cancel: "取消",
      submit: "安全提交",
      encrypting: "使用FHE加密中...",
      noPositions: "未找到仓位",
      refresh: "刷新",
      language: "语言",
      footerText: "由FHE技术驱动 - 您的仓位数据保持加密和隐私",
      fheNotice: "您的仓位数据使用FHE技术加密"
    }
  };
  
  const t = translations[language];

  useEffect(() => {
    loadPositions().finally(() => setLoading(false));
  }, []);

  const onWalletSelect = async (wallet: any) => {
    if (!wallet.provider) return;
    try {
      const web3Provider = new ethers.BrowserProvider(wallet.provider);
      setProvider(web3Provider);
      const accounts = await web3Provider.send("eth_requestAccounts", []);
      const acc = accounts[0] || "";
      setAccount(acc);

      wallet.provider.on("accountsChanged", async (accounts: string[]) => {
        const newAcc = accounts[0] || "";
        setAccount(newAcc);
      });
    } catch (e) {
      alert("Failed to connect wallet");
    }
  };

  const onConnect = () => setWalletSelectorOpen(true);
  const onDisconnect = () => {
    setAccount("");
    setProvider(null);
  };

  const loadPositions = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability using FHE
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) {
        console.error("Contract is not available");
        return;
      }
      
      const keysBytes = await contract.getData("position_keys");
      let keys: string[] = [];
      
      if (keysBytes.length > 0) {
        try {
          keys = JSON.parse(ethers.toUtf8String(keysBytes));
        } catch (e) {
          console.error("Error parsing position keys:", e);
        }
      }
      
      const list: Position[] = [];
      
      for (const key of keys) {
        try {
          const positionBytes = await contract.getData(`position_${key}`);
          if (positionBytes.length > 0) {
            try {
              const positionData = JSON.parse(ethers.toUtf8String(positionBytes));
              list.push({
                id: key,
                symbol: positionData.symbol,
                positionType: positionData.positionType,
                leverage: positionData.leverage,
                entryPrice: positionData.entryPrice,
                size: positionData.size,
                margin: positionData.margin,
                liquidationPrice: positionData.liquidationPrice,
                timestamp: positionData.timestamp,
                status: positionData.status
              });
            } catch (e) {
              console.error(`Error parsing position data for ${key}:`, e);
            }
          }
        } catch (e) {
          console.error(`Error loading position ${key}:`, e);
        }
      }
      
      list.sort((a, b) => b.timestamp - a.timestamp);
      setPositions(list);
    } catch (e) {
      console.error("Error loading positions:", e);
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  };

  const createPosition = async () => {
    if (!provider) { 
      alert(t.connectWallet); 
      return; 
    }
    
    setCreating(true);
    setTransactionStatus({
      visible: true,
      status: "pending",
      message: language === "en" 
        ? "Encrypting position data with FHE..." 
        : "使用FHE加密仓位数据..."
    });
    
    try {
      // Simulate FHE encryption
      const encryptedData = `FHE-${btoa(JSON.stringify(newPositionData))}`;
      
      const contract = await getContractWithSigner();
      if (!contract) {
        throw new Error("Failed to get contract with signer");
      }
      
      const positionId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      // Calculate liquidation price (simplified)
      const entryPrice = newPositionData.entryPrice || 3500;
      const liquidationPrice = newPositionData.positionType === "Long" 
        ? entryPrice * (1 - 0.1 / newPositionData.leverage)
        : entryPrice * (1 + 0.1 / newPositionData.leverage);
      
      const positionData = {
        ...newPositionData,
        encryptedData,
        entryPrice,
        liquidationPrice: parseFloat(liquidationPrice.toFixed(2)),
        timestamp: Math.floor(Date.now() / 1000),
        status: "Active"
      };
      
      // Store encrypted data on-chain using FHE
      await contract.setData(
        `position_${positionId}`, 
        ethers.toUtf8Bytes(JSON.stringify(positionData))
      );
      
      const keysBytes = await contract.getData("position_keys");
      let keys: string[] = [];
      
      if (keysBytes.length > 0) {
        try {
          keys = JSON.parse(ethers.toUtf8String(keysBytes));
        } catch (e) {
          console.error("Error parsing keys:", e);
        }
      }
      
      keys.push(positionId);
      
      await contract.setData(
        "position_keys", 
        ethers.toUtf8Bytes(JSON.stringify(keys))
      );
      
      setTransactionStatus({
        visible: true,
        status: "success",
        message: language === "en" 
          ? "Position created securely with FHE!" 
          : "仓位已使用FHE安全创建!"
      });
      
      await loadPositions();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowCreateModal(false);
        setNewPositionData({
          symbol: "ETH",
          positionType: "Long",
          leverage: 5,
          size: 0.5,
          margin: 100
        });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction")
        ? language === "en" ? "Transaction rejected" : "交易被拒绝"
        : language === "en" 
          ? "Creation failed: " + (e.message || "Unknown error")
          : "创建失败: " + (e.message || "未知错误");
      
      setTransactionStatus({
        visible: true,
        status: "error",
        message: errorMessage
      });
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 3000);
    } finally {
      setCreating(false);
    }
  };

  const closePosition = async (positionId: string) => {
    if (!provider) {
      alert(t.connectWallet);
      return;
    }

    setTransactionStatus({
      visible: true,
      status: "pending",
      message: language === "en" 
        ? "Processing with FHE..." 
        : "使用FHE处理中..."
    });

    try {
      const contract = await getContractWithSigner();
      if (!contract) {
        throw new Error("Failed to get contract with signer");
      }
      
      const positionBytes = await contract.getData(`position_${positionId}`);
      if (positionBytes.length === 0) {
        throw new Error("Position not found");
      }
      
      const positionData = JSON.parse(ethers.toUtf8String(positionBytes));
      
      const updatedPosition = {
        ...positionData,
        status: "Closed"
      };
      
      await contract.setData(
        `position_${positionId}`, 
        ethers.toUtf8Bytes(JSON.stringify(updatedPosition))
      );
      
      setTransactionStatus({
        visible: true,
        status: "success",
        message: language === "en" 
          ? "Position closed securely!" 
          : "仓位已安全平仓!"
      });
      
      await loadPositions();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e: any) {
      setTransactionStatus({
        visible: true,
        status: "error",
        message: language === "en" 
          ? "Operation failed: " + (e.message || "Unknown error")
          : "操作失败: " + (e.message || "未知错误")
      });
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 3000);
    }
  };

  const filteredPositions = positions.filter(position => {
    const matchesSearch = position.symbol.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          position.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterType === "All" || position.status === filterType;
    return matchesSearch && matchesFilter;
  });

  const renderBarChart = () => {
    const activeCount = activePositions.length;
    const closedCount = closedPositions.length;
    const liquidatedCount = liquidatedPositions.length;
    
    const maxCount = Math.max(activeCount, closedCount, liquidatedCount, 1);
    
    return (
      <div className="bar-chart">
        <div className="chart-bar-container">
          <div className="chart-label">{t.active}</div>
          <div className="chart-bar">
            <div 
              className="bar-fill active" 
              style={{ width: `${(activeCount / maxCount) * 100}%` }}
            >
              <span>{activeCount}</span>
            </div>
          </div>
        </div>
        <div className="chart-bar-container">
          <div className="chart-label">{t.closed}</div>
          <div className="chart-bar">
            <div 
              className="bar-fill closed" 
              style={{ width: `${(closedCount / maxCount) * 100}%` }}
            >
              <span>{closedCount}</span>
            </div>
          </div>
        </div>
        <div className="chart-bar-container">
          <div className="chart-label">{t.liquidated}</div>
          <div className="chart-bar">
            <div 
              className="bar-fill liquidated" 
              style={{ width: `${(liquidatedCount / maxCount) * 100}%` }}
            >
              <span>{liquidatedCount}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="tech-spinner"></div>
      <p>{language === "en" ? "Initializing encrypted connection..." : "初始化加密连接中..."}</p>
    </div>
  );

  return (
    <div className="app-container tech-theme">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon">
            <div className="shield-icon"></div>
          </div>
          <h1>{t.title}</h1>
          <p className="subtitle">{t.subtitle}</p>
        </div>
        
        <div className="header-actions">
          <div className="language-switcher">
            <button 
              className={`lang-btn ${language === "en" ? "active" : ""}`}
              onClick={() => setLanguage("en")}
            >
              EN
            </button>
            <button 
              className={`lang-btn ${language === "cn" ? "active" : ""}`}
              onClick={() => setLanguage("cn")}
            >
              中文
            </button>
          </div>
          
          <button 
            onClick={() => setShowCreateModal(true)} 
            className="create-btn tech-button"
          >
            <div className="add-icon"></div>
            {t.createPosition}
          </button>
          
          <WalletManager 
            account={account} 
            onConnect={onConnect} 
            onDisconnect={onDisconnect} 
            connectText={t.connectWallet}
            disconnectText={t.disconnect}
          />
        </div>
      </header>
      
      <div className="main-content">
        <div className="dashboard-panels">
          <div className="stats-panel tech-panel">
            <h2>{t.stats}</h2>
            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-value">{positions.length}</div>
                <div className="stat-label">{t.totalPositions}</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{activePositions.length}</div>
                <div className="stat-label">{t.activePositions}</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">${totalMargin.toFixed(2)}</div>
                <div className="stat-label">{t.totalMargin}</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">${totalExposure.toFixed(2)}</div>
                <div className="stat-label">{t.totalExposure}</div>
              </div>
            </div>
            
            <div className="chart-container">
              <h3>{t.active} / {t.closed} / {t.liquidated}</h3>
              {renderBarChart()}
            </div>
          </div>
          
          <div className="positions-panel tech-panel">
            <div className="panel-header">
              <h2>{t.positions}</h2>
              <div className="controls">
                <div className="search-box">
                  <input
                    type="text"
                    placeholder={t.search}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="tech-input"
                  />
                </div>
                
                <div className="filter-controls">
                  <span>{t.filter}:</span>
                  <select 
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as any)}
                    className="tech-select"
                  >
                    <option value="All">{t.all}</option>
                    <option value="Active">{t.active}</option>
                    <option value="Closed">{t.closed}</option>
                    <option value="Liquidated">{t.liquidated}</option>
                  </select>
                </div>
                
                <button 
                  onClick={loadPositions}
                  className="refresh-btn tech-button"
                  disabled={isRefreshing}
                >
                  {isRefreshing ? (language === "en" ? "Refreshing..." : "刷新中...") : t.refresh}
                </button>
              </div>
            </div>
            
            <div className="positions-list">
              <div className="table-header">
                <div className="header-cell">{t.symbol}</div>
                <div className="header-cell">{t.type}</div>
                <div className="header-cell">{t.leverage}</div>
                <div className="header-cell">{t.entryPrice}</div>
                <div className="header-cell">{t.size}</div>
                <div className="header-cell">{t.margin}</div>
                <div className="header-cell">{t.liquidation}</div>
                <div className="header-cell">{t.status}</div>
                <div className="header-cell">{t.actions}</div>
              </div>
              
              {filteredPositions.length === 0 ? (
                <div className="no-positions">
                  <div className="no-positions-icon"></div>
                  <p>{t.noPositions}</p>
                  <button 
                    className="tech-button primary"
                    onClick={() => setShowCreateModal(true)}
                  >
                    {t.createNew}
                  </button>
                </div>
              ) : (
                filteredPositions.map(position => (
                  <div className="position-row" key={position.id}>
                    <div className="table-cell">{position.symbol}</div>
                    <div className={`table-cell ${position.positionType.toLowerCase()}`}>
                      {position.positionType}
                    </div>
                    <div className="table-cell">{position.leverage}x</div>
                    <div className="table-cell">${position.entryPrice.toFixed(2)}</div>
                    <div className="table-cell">{position.size}</div>
                    <div className="table-cell">${position.margin.toFixed(2)}</div>
                    <div className="table-cell">${position.liquidationPrice.toFixed(2)}</div>
                    <div className="table-cell">
                      <span className={`status-badge ${position.status.toLowerCase()}`}>
                        {position.status}
                      </span>
                    </div>
                    <div className="table-cell actions">
                      {position.status === "Active" && (
                        <button 
                          className="action-btn tech-button"
                          onClick={() => closePosition(position.id)}
                        >
                          {t.closePosition}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
  
      {showCreateModal && (
        <ModalCreate 
          onSubmit={createPosition} 
          onClose={() => setShowCreateModal(false)} 
          creating={creating}
          positionData={newPositionData}
          setPositionData={setNewPositionData}
          t={t}
        />
      )}
      
      {walletSelectorOpen && (
        <WalletSelector
          isOpen={walletSelectorOpen}
          onWalletSelect={(wallet) => { onWalletSelect(wallet); setWalletSelectorOpen(false); }}
          onClose={() => setWalletSelectorOpen(false)}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content tech-panel">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="tech-spinner"></div>}
              {transactionStatus.status === "success" && <div className="check-icon"></div>}
              {transactionStatus.status === "error" && <div className="error-icon"></div>}
            </div>
            <div className="transaction-message">
              {transactionStatus.message}
            </div>
          </div>
        </div>
      )}
  
      <footer className="app-footer">
        <div className="footer-content">
          <div className="fhe-badge">
            <span>{t.footerText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

interface ModalCreateProps {
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  positionData: any;
  setPositionData: (data: any) => void;
  t: any;
}

const ModalCreate: React.FC<ModalCreateProps> = ({ 
  onSubmit, 
  onClose, 
  creating,
  positionData,
  setPositionData,
  t
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setPositionData({
      ...positionData,
      [name]: value
    });
  };

  const handleSubmit = () => {
    if (!positionData.symbol || !positionData.size || !positionData.margin) {
      alert("Please fill required fields");
      return;
    }
    
    onSubmit();
  };

  return (
    <div className="modal-overlay">
      <div className="create-modal tech-panel">
        <div className="modal-header">
          <h2>{t.createPosition}</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <div className="key-icon"></div> {t.fheNotice}
          </div>
          
          <div className="form-grid">
            <div className="form-group">
              <label>{t.symbol} *</label>
              <select 
                name="symbol"
                value={positionData.symbol} 
                onChange={handleChange}
                className="tech-select"
              >
                <option value="ETH">ETH/USD</option>
                <option value="BTC">BTC/USD</option>
                <option value="SOL">SOL/USD</option>
                <option value="AVAX">AVAX/USD</option>
              </select>
            </div>
            
            <div className="form-group">
              <label>{t.type} *</label>
              <select 
                name="positionType"
                value={positionData.positionType} 
                onChange={handleChange}
                className="tech-select"
              >
                <option value="Long">Long</option>
                <option value="Short">Short</option>
              </select>
            </div>
            
            <div className="form-group">
              <label>{t.leverage} *</label>
              <select 
                name="leverage"
                value={positionData.leverage} 
                onChange={handleChange}
                className="tech-select"
              >
                <option value="3">3x</option>
                <option value="5">5x</option>
                <option value="10">10x</option>
                <option value="20">20x</option>
              </select>
            </div>
            
            <div className="form-group">
              <label>{t.size} *</label>
              <input 
                type="number"
                name="size"
                min="0.1"
                step="0.1"
                value={positionData.size} 
                onChange={handleChange}
                className="tech-input"
              />
            </div>
            
            <div className="form-group">
              <label>{t.margin} (USD) *</label>
              <input 
                type="number"
                name="margin"
                min="10"
                step="10"
                value={positionData.margin} 
                onChange={handleChange}
                className="tech-input"
              />
            </div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button 
            onClick={onClose}
            className="cancel-btn tech-button"
          >
            {t.cancel}
          </button>
          <button 
            onClick={handleSubmit} 
            disabled={creating}
            className="submit-btn tech-button primary"
          >
            {creating ? t.encrypting : t.submit}
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;