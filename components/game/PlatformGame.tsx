"use client";

import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import type { PlatformLevel } from '@/lib/platformLevels';
import { getAllPlatformLevels } from '@/lib/platformLevels';
import type { Campaign, CampaignLevel, Question } from '@/lib/campaigns';
import QuizModal from './QuizModal';
import LevelCompleteModal from './LevelCompleteModal';
import CampaignSelector from './CampaignSelector';
import { Gamepad2, Star, Coins, RotateCcw } from 'lucide-react';
import QuestionModal from './QuestionModal';
import DeathQuizModal from './DeathQuizModal';
import { useGameStore } from '@/store/gameStore';
import { usePetStore } from '@/store/petStore';
import { useAuthStore } from '@/store/authStore';
import { useCoinStore } from '@/store/coinStore';
import '@/lib/soundEffects';  // 初始化音效系统
import { generateQuestionsForLevel, generateQuestionsForAgeGroup } from '@/lib/campaigns';
import { MobileGameWrapper } from './MobileGameWrapper';
import { AgeGroup } from '@/types/ageGroup';
import { useDeviceType } from '@/hooks/useDeviceType';
import { grantLevelCompleteReward } from '@/lib/utils/foodRewards';
import { showFoodRewardToast } from '@/components/ui/FoodRewardToast';
import { showCoinRewardToast } from '@/components/ui/CoinRewardToast';
import { addCoinsToServer } from '@/lib/api/coinAPI';
import { shouldAutoGrantCampaignSkill } from '@/lib/skills';
import type { CampaignQuestionMode } from '@/lib/gameplayText';
import { installPhaserAudioGuard } from '@/lib/game/phaserAudioGuard';
import { destroyPhaserGameSafely } from '@/lib/game/phaserLifecycle';
import ExpeditionBriefing from '@/components/expedition/ExpeditionBriefing';
import { generateExpeditionLevel } from '@/lib/expedition/generator';
import type { ExpeditionNarration } from '@/lib/expedition/story';

/** 无尽远征的启动参数 */
export interface ExpeditionLaunchConfig {
    /** 决定地形。同一 seed + depth 得到同一张图。 */
    seed: string;
    /** 第几层，从 1 开始 */
    depth: number;
    ageGroup?: AgeGroup | null;
    /** 这一层通关时回调（用来推进到下一层） */
    onClear?: (depth: number) => void;
}

interface PlatformGameProps {
    onExit: () => void;
    /** 传了就进入「无尽远征」模式：程序化生成关卡，不显示战役选择器 */
    expedition?: ExpeditionLaunchConfig;
}

export default function PlatformGame({ onExit, expedition }: PlatformGameProps) {
    const BASE_CAMPAIGN_LIVES = 3;
    const gameRef = useRef<Phaser.Game | null>(null);
    const parentRef = useRef<HTMLDivElement>(null);
    const startLevelRequestRef = useRef(0);
    const { isTouchDevice } = useDeviceType();

    const setDevPlatformGame = (game: Phaser.Game | null) => {
        if (
            typeof window !== 'undefined' &&
            (process.env.NODE_ENV === 'development' ||
                Boolean((window as Window & { __enableWorldDebug?: boolean }).__enableWorldDebug))
        ) {
            (window as Window & { __platformPhaserGame?: Phaser.Game | null }).__platformPhaserGame = game;
        }
    };

    const destroyPlatformGame = () => {
        destroyPhaserGameSafely(gameRef.current, parentRef.current);
        gameRef.current = null;
        setDevPlatformGame(null);
    };

    useEffect(() => {
        return () => {
            startLevelRequestRef.current += 1;
        };
    }, []);
    
    // 战役系统状态
    const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
    const [currentCampaignLevel, setCurrentCampaignLevel] = useState<CampaignLevel | null>(null);
    const [currentLevelIndex, setCurrentLevelIndex] = useState(0);
    const [showCampaignSelector, setShowCampaignSelector] = useState(true);
    const [currentAgeGroup, setCurrentAgeGroup] = useState<AgeGroup | null>(null); // 当前年龄段
    // 无尽远征：程序化生成的关卡与旁白
    const [expeditionLevel, setExpeditionLevel] = useState<CampaignLevel | null>(null);
    const [expeditionNarration, setExpeditionNarration] = useState<ExpeditionNarration | null>(null);
    
    // 题目系统状态
    const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
    const [questionIndex, setQuestionIndex] = useState(0);
    const [showQuestion, setShowQuestion] = useState(false);
    const [questionMode, setQuestionMode] = useState<CampaignQuestionMode>('challenge');
    const [isLevelFailed, setIsLevelFailed] = useState(false); // 标记关卡是否失败
    
    // 复活系统状态
    const [showReviveModal, setShowReviveModal] = useState(false);
    const [playerLives, setPlayerLives] = useState(3);
    
    // 原有状态（保持兼容）
    const [currentLevel, setCurrentLevel] = useState<PlatformLevel | null>(null);
    const [showLevelSelect, setShowLevelSelect] = useState(false);
    const [showQuiz, setShowQuiz] = useState(false);
    const [showLevelComplete, setShowLevelComplete] = useState(false);
    const [levelCompleteData, setLevelCompleteData] = useState<any>(null);
    
    const { 
        addXp, 
        addCoins,
        skills,
        unlockSkill,
        coins,
        completedCampaigns,
        campaignProgress,
        completeCampaignLevel,
        completeCampaign,
        completeAgeGroupCampaign,
        completeAgeGroupLevel,
        ageGroupCampaignProgress
    } = useGameStore();
    const { token } = useAuthStore();
    const { loadBalance } = useCoinStore();
    const allLevels = getAllPlatformLevels();

    const syncCoinsToServer = async (amount: number, source: string, description: string) => {
        if (!amount || !token) return;
        try {
            await addCoinsToServer(amount, source, description, token);
            loadBalance(token).catch(() => {});
        } catch (error) {
            console.error('[PlatformGame] Failed to sync coins:', error);
        }
    };

    const hasSkill = (skillId: string) => skills.includes(skillId);

    const getCampaignStartingLives = () => (
        hasSkill('academic_master') ? BASE_CAMPAIGN_LIVES + 1 : BASE_CAMPAIGN_LIVES
    );

    const applyCampaignRewardBonuses = (baseXp: number, baseCoins: number) => ({
        xp: Math.round(baseXp * (hasSkill('ancient_wisdom') ? 1.1 : 1)),
        coins: Math.round(baseCoins * (hasSkill('school_star') ? 1.1 : 1)),
    });

    const unlockRewardSkills = (rewardSkills?: string[] | string) => {
        const skillIds = Array.isArray(rewardSkills)
            ? rewardSkills
            : rewardSkills
                ? [rewardSkills]
                : [];

        if (!skillIds.length) return;

        skillIds.forEach((skillId) => {
            if (skillId && shouldAutoGrantCampaignSkill(skillId)) {
                unlockSkill(skillId);
            }
        });
    };

    const buildRuntimeCampaignLevel = (campaignLevel: CampaignLevel, levelIndex: number, ageGroup?: AgeGroup | null) => {
        const hasQuestionTriggers = Boolean(campaignLevel.campaignMapData?.questionTriggers?.length);
        const questionCount = Math.max(
            campaignLevel.questions?.length || 0,
            campaignLevel.id.endsWith('_5') ? 3 : 1,
        );

        if (hasQuestionTriggers) {
            return campaignLevel;
        }

        const randomQuestions = ageGroup
            ? generateQuestionsForAgeGroup(ageGroup, questionCount)
            : generateQuestionsForLevel(levelIndex + 1, questionCount);

        return {
            ...campaignLevel,
            questions: randomQuestions.length > 0 ? randomQuestions : campaignLevel.questions,
        };
    };

    useEffect(() => {
        // 监听关卡内答题触发事件
        const handleShowQuestion = (event: any) => {
            const { question, onAnswer } = event.detail;
            console.log('[PlatformGame] 收到答题触发事件:', question);
            
            // 保存答题回调
            (window as any).__questionCallback = onAnswer;
            
            // 显示题目
            setQuestionMode('challenge');
            setCurrentQuestion(question);
            setShowQuestion(true);
        };
        
        window.addEventListener('showQuestion', handleShowQuestion);
        
        // 监听玩家死亡事件（统一使用复活系统）
        const handlePlayerDeath = (event: any) => {
            console.log('[PlatformGame] 玩家死亡，显示复活题目');
            // 死亡时始终显示复活题目，答对才能重新开始
            setShowReviveModal(true);
        };
        
        window.addEventListener('playerDeath', handlePlayerDeath);
        
        // 监听关卡完成事件
        const handleLevelComplete = (event: any) => {
            const data = event.detail;
            
            if (currentCampaignLevel) {
                // 战役模式
                if (data.success) {
                    // 成功：销毁游戏实例，显示题目挑战
                    destroyPlatformGame();
                    
                    setIsLevelFailed(false); // 重置失败标记
                    if (currentCampaignLevel.questions.length > 0) {
                        setQuestionMode('clear');
                        setCurrentQuestion(currentCampaignLevel.questions[0]);
                        setQuestionIndex(0);
                        setShowQuestion(true);
                    } else {
                        // 没有题目，直接完成关卡
                        handleCampaignLevelComplete();
                    }
                } else {
                    // 失败：不销毁游戏实例，弹出题目，答对后重新开始
                    console.log('[PlatformGame] 关卡失败，弹出重生题目（保留游戏实例）');
                    setIsLevelFailed(true); // 标记为失败
                    if (currentCampaignLevel.questions.length > 0) {
                        setQuestionMode('retry');
                        setCurrentQuestion(currentCampaignLevel.questions[0]);
                        setQuestionIndex(0);
                        setShowQuestion(true);
                    } else {
                        // 没有题目，销毁游戏实例并显示失败界面
                        destroyPlatformGame();
                        setLevelCompleteData({
                            success: false,
                            title: currentCampaignLevel.name,
                            score: data.score,
                            timeElapsed: data.timeElapsed,
                            objectives: [],
                            rewards: { exp: 0, coins: 0 }
                        });
                        setShowLevelComplete(true);
                    }
                }
            } else {
                // 非战役模式：销毁游戏实例，设置关卡完成数据
                destroyPlatformGame();
                
                setLevelCompleteData({
                    success: data.success,
                    title: data.levelTitle,
                    score: data.score,
                    timeElapsed: data.timeElapsed,
                    objectives: data.objectives,
                    rewards: data.rewards
                });
                
                setShowLevelComplete(true);
            }
        };

        window.addEventListener('platformLevelComplete', handleLevelComplete);

        return () => {
            window.removeEventListener('showQuestion', handleShowQuestion);
            window.removeEventListener('playerDeath', handlePlayerDeath);
            window.removeEventListener('platformLevelComplete', handleLevelComplete);
            destroyPlatformGame();
        };
    }, [currentCampaignLevel, playerLives]);

    // 战役选择处理（支持指定关卡和年龄段）
    const handleSelectCampaign = (campaign: Campaign, levelIndex: number = 0, ageGroup?: AgeGroup) => {
        console.log('[PlatformGame] 选择战役关卡:', campaign.name, '关卡索引:', levelIndex, '年龄段:', ageGroup);
        
        setSelectedCampaign(campaign);
        setCurrentLevelIndex(levelIndex);
        setShowCampaignSelector(false);
        if (ageGroup) {
            setCurrentAgeGroup(ageGroup);
        }
        
        // 直接启动指定关卡
        const campaignLevel = campaign.levels[levelIndex];
        
        // 🔥 根据年龄段生成题目
        const levelWithRandomQuestions = buildRuntimeCampaignLevel(campaignLevel, levelIndex, ageGroup);
        console.log(
            '[PlatformGame] runtime questions prepared:',
            levelWithRandomQuestions.questions?.length || 0,
            ageGroup ? `(${ageGroup})` : '(default)',
        );
        
        setCurrentCampaignLevel(levelWithRandomQuestions);
        setPlayerLives(getCampaignStartingLives());
        setQuestionMode('challenge');
        
        // 重置题目状态
        setCurrentQuestion(null);
        setQuestionIndex(0);
        setShowQuestion(false);
        setIsLevelFailed(false);
        
        // 传递带有正确题目的关卡数据和年龄段
        startCampaignLevelWithIndex(levelWithRandomQuestions, levelIndex, ageGroup);
    };

    // 无尽远征：按种子生成本层的地形与旁白。换个种子就是换一张图。
    useEffect(() => {
        if (!expedition) return;
        const generated = generateExpeditionLevel({
            seed: expedition.seed,
            depth: expedition.depth,
            ageGroup: expedition.ageGroup,
        });
        setExpeditionLevel(generated.level);
        setExpeditionNarration(generated.narration);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expedition?.seed, expedition?.depth]);

    // 开始远征关卡：把生成好的关卡包成一个临时战役，复用现有引擎。
    const startExpeditionLevel = () => {
        if (!expedition || !expeditionLevel || !expeditionNarration) return;
        const syntheticCampaign: Campaign = {
            id: `expedition_run_${expedition.seed}`,
            name: `${expeditionNarration.act.title} · 第 ${expedition.depth} 层`,
            description: expeditionNarration.objective,
            location: expeditionNarration.act.location,
            theme: expeditionNarration.act.atmosphere,
            story: expeditionNarration.act.intro,
            levels: [expeditionLevel],
            rewards: { xp: 0, coins: 0 },
        };
        setExpeditionNarration(null);
        handleSelectCampaign(syntheticCampaign, 0, expedition.ageGroup ?? undefined);
    };

    // 题目回答正确
    const handleQuestionCorrect = () => {
        console.log('[PlatformGame] handleQuestionCorrect 被调用');
        console.log('[PlatformGame] 当前题目索引:', questionIndex);
        
        setShowQuestion(false);
        
        // 检查是否是关卡内答题触发点
        const questionCallback = (window as any).__questionCallback;
        if (questionCallback) {
            console.log('[PlatformGame] 调用关卡内答题回调（答对）');
            questionCallback(true, '');
            (window as any).__questionCallback = null;
            return;
        }
        
        // 否则是关卡结束答题
        console.log('[PlatformGame] isLevelFailed:', isLevelFailed);
        console.log('[PlatformGame] currentCampaignLevel:', currentCampaignLevel);
        
        if (!currentCampaignLevel) {
            console.log('[PlatformGame] 错误：currentCampaignLevel 为空！');
            return;
        }
        
        // 检查是失败重生还是成功通关
        if (isLevelFailed) {
            // 失败后答对题目：重新开始当前关卡
            console.log('[PlatformGame] 失败重生：答对题目，重新开始当前关卡');
            setIsLevelFailed(false); // 重置失败标记
            setTimeout(() => {
                startCampaignLevelWithIndex(currentCampaignLevel, currentLevelIndex, currentAgeGroup);
            }, 500);
        } else {
            // 成功后答对题目：检查是否还有更多题目
            const nextQuestionIndex = questionIndex + 1;
            console.log('[PlatformGame] 下一题索引:', nextQuestionIndex, '总题目数:', currentCampaignLevel.questions.length);
            
            if (nextQuestionIndex < currentCampaignLevel.questions.length) {
                // 还有题目，显示下一题
                console.log('[PlatformGame] 显示下一题');
                setQuestionIndex(nextQuestionIndex);
                setCurrentQuestion(currentCampaignLevel.questions[nextQuestionIndex]);
                setTimeout(() => {
                    setShowQuestion(true);
                }, 500); // 延迟0.5秒显示下一题
            } else {
                // 所有题目答完，完成关卡
                console.log('[PlatformGame] 所有题目答完，完成关卡');
                handleCampaignLevelComplete();
            }
        }
    };

    // 题目回答错误
    const handleQuestionWrong = () => {
        console.log('[PlatformGame] 答题错误');
        setShowQuestion(false);
        
        // 检查是否是关卡内答题触发点
        const questionCallback = (window as any).__questionCallback;
        if (questionCallback) {
            console.log('[PlatformGame] 调用关卡内答题回调（答错）');
            questionCallback(false, '');
            (window as any).__questionCallback = null;
            return;
        }
        
        // 否则是关卡结束答题，重新开始关卡
        console.log('[PlatformGame] 关卡结束答题错误，重新开始关卡');
        if (currentCampaignLevel) {
            // 延迟一下再重启，让用户看到错误提示
            setTimeout(() => {
                startCampaignLevelWithIndex(currentCampaignLevel, currentLevelIndex, currentAgeGroup);
            }, 500);
        }
    };

    // 完成战役关卡
    const handleCampaignLevelComplete = async () => {
        if (!selectedCampaign || !currentCampaignLevel) return;
        
        console.log('[PlatformGame] 完成关卡:', currentCampaignLevel.name, '当前索引:', currentLevelIndex, '年龄段:', currentAgeGroup);
        
        // 获取奖励金额
        const rewardValues = applyCampaignRewardBonuses(
            currentCampaignLevel.rewards.xp,
            currentCampaignLevel.rewards.coins,
        );
        const coinsEarned = rewardValues.coins;
        const xpEarned = rewardValues.xp;
        
        // 添加奖励
        addXp(xpEarned);
        addCoins(coinsEarned);
        
        // 🪙 显示金币奖励Toast
        if (coinsEarned > 0) {
            showCoinRewardToast(coinsEarned, `完成关卡: ${currentCampaignLevel.name}`, 'reward');
            syncCoinsToServer(coinsEarned, 'campaign_level_complete', `完成关卡: ${currentCampaignLevel.name}`);
        }
        
        // 🍖 发放食物奖励
        try {
            // 根据关卡难度发放食物（默认中等难度）
            const difficulty = 'medium';
            await grantLevelCompleteReward(difficulty, showFoodRewardToast);
            console.log('[PlatformGame] 食物奖励发放成功');
        } catch (error) {
            console.error('[PlatformGame] 食物奖励发放失败:', error);
            // 奖励失败不影响关卡完成
        }
        
        // 🐕 自动喂食宠物（已移除，改为手动喂食）
        // 玩家需要使用获得的食物手动喂养宠物
        
        // 🔥 标记关卡完成（使用年龄段独立进度）
        unlockRewardSkills(currentCampaignLevel.rewards.skills ?? (currentCampaignLevel.rewards as any).skill);

        // 无尽远征的关卡不进战役进度（否则战役地图里会塞一堆 expedition_N）
        if (!expedition) {
            if (currentAgeGroup) {
                completeAgeGroupLevel(currentAgeGroup, currentCampaignLevel.id);
            } else {
                completeCampaignLevel(currentCampaignLevel.id);
            }
        }
        
        const nextLevelIndex = currentLevelIndex + 1;
        console.log('[PlatformGame] 下一关索引:', nextLevelIndex, '总关卡数:', selectedCampaign.levels.length);
        
        if (nextLevelIndex < selectedCampaign.levels.length) {
            // 进入下一关
            console.log('[PlatformGame] 进入下一关:', selectedCampaign.levels[nextLevelIndex].name, '年龄段:', currentAgeGroup);
            setCurrentLevelIndex(nextLevelIndex);
            // 延迟启动下一关，确保状态更新和UI刷新
            setTimeout(() => {
                startCampaignLevelWithIndex(selectedCampaign.levels[nextLevelIndex], nextLevelIndex, currentAgeGroup);
            }, 100);
        } else {
            // 战役完成
            console.log('[PlatformGame] 战役完成!', '年龄段:', currentAgeGroup);
            // 🔥 标记战役完成（使用年龄段独立进度）
            const alreadyCompletedCampaign = currentAgeGroup
                ? Boolean(ageGroupCampaignProgress[currentAgeGroup]?.completed.includes(selectedCampaign.id))
                : completedCampaigns.includes(selectedCampaign.id);

            if (!alreadyCompletedCampaign) {
                const campaignRewardValues = applyCampaignRewardBonuses(
                    selectedCampaign.rewards.xp,
                    selectedCampaign.rewards.coins,
                );
                addXp(campaignRewardValues.xp);
                addCoins(campaignRewardValues.coins);
                unlockRewardSkills(selectedCampaign.rewards.skills ?? (selectedCampaign.rewards as any).skill);

                if (campaignRewardValues.coins > 0) {
                    showCoinRewardToast(
                        campaignRewardValues.coins,
                        `完成战役: ${selectedCampaign.name}`,
                        'reward',
                    );
                    syncCoinsToServer(
                        campaignRewardValues.coins,
                        'campaign_complete',
                        `完成战役: ${selectedCampaign.name}`,
                    );
                }
            }

            if (!expedition) {
                if (currentAgeGroup) {
                    completeAgeGroupCampaign(currentAgeGroup, selectedCampaign.id);
                } else {
                    completeCampaign(selectedCampaign.id);
                }
            }
            // 🔥 延迟返回战役列表，确保状态更新完成
            // 这样可以避免 CampaignSelector 在状态更新前渲染导致解锁状态不正确
            setTimeout(() => {
                setShowCampaignSelector(true);
                setSelectedCampaign(null);
                setCurrentCampaignLevel(null);
            }, 100);
        }
    };

    // 开始战役关卡（带索引和年龄段）
    const startCampaignLevelWithIndex = (campaignLevel: CampaignLevel, levelIndex: number, ageGroup?: AgeGroup | null) => {
        // 使用传入的年龄段或当前状态
        const activeAgeGroup = ageGroup || currentAgeGroup;
        
        console.log('[PlatformGame] startCampaignLevelWithIndex 被调用');
        console.log('[PlatformGame] campaignLevel:', campaignLevel.name);
        console.log('[PlatformGame] levelIndex:', levelIndex);
        console.log('[PlatformGame] activeAgeGroup:', activeAgeGroup);
        console.log('[PlatformGame] 传入的题目数量:', campaignLevel.questions?.length);
        
        // 先销毁现有游戏实例
        if (gameRef.current) {
            console.log('[PlatformGame] 销毁现有游戏实例');
            startLevelRequestRef.current += 1;
            destroyPlatformGame();
        }
        
        // 🔥 检查是否已经有年龄段题目（通过题目ID前缀判断）
        const levelWithRandomQuestions = buildRuntimeCampaignLevel(campaignLevel, levelIndex, activeAgeGroup);
        console.log(
            '[PlatformGame] start level with runtime questions:',
            levelWithRandomQuestions.questions?.length || 0,
            activeAgeGroup ? `(${activeAgeGroup})` : '(default)',
        );
        
        setCurrentCampaignLevel(levelWithRandomQuestions);
        setPlayerLives(getCampaignStartingLives()); // 重置生命数
        
        // 重置题目状态
        setCurrentQuestion(null);
        setQuestionIndex(0);
        setShowQuestion(false);
        
        // 如果战役关卡有自定义地图数据，使用它；否则使用默认关卡
        let levelData: any;
        if (campaignLevel.campaignMapData || campaignLevel.mapData) {
            // 将战役地图数据转换为关卡数据格式
            levelData = {
                id: campaignLevel.id,
                title: campaignLevel.name,
                description: campaignLevel.description,
                story: campaignLevel.story || campaignLevel.description,
                questions: levelWithRandomQuestions.questions,
                difficulty: 'medium',
                objectives: campaignLevel.objectives?.length
                    ? campaignLevel.objectives
                    : [{ type: 'reach' as const, description: '到达终点' }],
                rewards: { exp: campaignLevel.rewards.xp, coins: campaignLevel.rewards.coins },
                campaignMapData: campaignLevel.campaignMapData || campaignLevel.mapData,
                bossConfig: campaignLevel.bossConfig // 传递Boss配置
            };
        } else {
            // 使用默认关卡数据
            levelData = allLevels[levelIndex % allLevels.length];
        }
        
        console.log('[PlatformGame] 使用的关卡数据:', levelData.title);
        console.log('[PlatformGame] Boss配置:', levelData.bossConfig);
        setCurrentLevel(levelData as PlatformLevel);
        startLevel(levelData as PlatformLevel);
    };

    const startLevel = async (level: PlatformLevel) => {
        const requestId = ++startLevelRequestRef.current;
        setCurrentLevel(level);
        setShowLevelSelect(false);
        setShowLevelComplete(false);
        setShowQuiz(false);

        // 等待DOM更新
        await new Promise(resolve => setTimeout(resolve, 100));

        if (
            requestId !== startLevelRequestRef.current ||
            !parentRef.current ||
            gameRef.current
        ) {
            return;
        }

        // 动态加载 Phaser 和场景
        installPhaserAudioGuard();
        const [{ default: Phaser }, { default: PlatformGameScene }] = await Promise.all([
            import('phaser'),
            import('@/components/world/scenes/PlatformGameScene'),
        ]);

        if (
            requestId !== startLevelRequestRef.current ||
            !parentRef.current ||
            gameRef.current
        ) {
            return;
        }

        // 检测是否为移动设备
        // 移动端使用自适应缩放
        const config: Phaser.Types.Core.GameConfig = {
            type: Phaser.AUTO,
            width: isTouchDevice ? 800 : 960,
            height: 600,
            parent: parentRef.current,
            physics: {
                default: 'arcade',
                arcade: {
                    gravity: { x: 0, y: 500 },
                    debug: false
                }
            },
            scene: [PlatformGameScene],
            backgroundColor: '#1a1a2e',
            // 🔥 修复移动端精灵抖动/虚像问题
            pixelArt: true,
            roundPixels: true,
            render: {
                antialias: false,
                pixelArt: true,
                roundPixels: true,
            },
            scale: {
                mode: Phaser.Scale.FIT,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
        };

        gameRef.current = new Phaser.Game(config);
        setDevPlatformGame(gameRef.current);
        
        // 启动场景并传递关卡数据
        gameRef.current.scene.start('PlatformGameScene', { level });
    };

    const restartLevel = () => {
        if (currentLevel) {
            startLevelRequestRef.current += 1;
            destroyPlatformGame();
            startLevel(currentLevel);
        }
    };

    const handleQuizCorrect = () => {
        if (!currentLevel) return;

        // 给予奖励
        addXp(currentLevel.rewards.exp);
        addCoins(currentLevel.rewards.coins);
        if (currentLevel.rewards.coins > 0) {
            showCoinRewardToast(currentLevel.rewards.coins, `完成关卡: ${currentLevel.title}`, 'reward');
            syncCoinsToServer(currentLevel.rewards.coins, 'level_complete', `完成关卡: ${currentLevel.title}`);
        }

        setShowQuiz(false);
        
        // 显示完成界面
        setTimeout(() => {
            alert(`恭喜通关！\n获得经验: ${currentLevel.rewards.exp}\n获得金币: ${currentLevel.rewards.coins}`);
            setShowLevelSelect(true);
            setCurrentLevel(null);
        }, 500);
    };

    const handleQuizWrong = () => {
        setShowQuiz(false);
        alert('答题错误！重新挑战关卡');
        restartLevel();
    };

    const handleQuizClose = () => {
        setShowQuiz(false);
        setShowLevelSelect(true);
        setCurrentLevel(null);
    };

    // 显示战役选择器
    // 无尽远征：进入关卡前的剧情简报
    if (expedition && expeditionNarration) {
        return (
            <ExpeditionBriefing
                narration={expeditionNarration}
                onStart={startExpeditionLevel}
                onQuit={onExit}
            />
        );
    }

    // 显示战役选择器（远征模式不显示）
    if (showCampaignSelector && !expedition) {
        return (
            <CampaignSelector
                onSelectCampaign={handleSelectCampaign}
                onClose={onExit}
            />
        );
    }

    if (showLevelSelect) {
        return (
            <div className="fixed inset-0 bg-gradient-to-b from-sky-100 via-emerald-50 to-sky-100 z-50 overflow-auto">
                {/* 春季主题头部 */}
                <div className="sticky top-0 bg-slate-800 backdrop-blur-sm border-b border-slate-700 p-4 z-10">
                    <div className="max-w-6xl mx-auto flex justify-between items-center">
                        <h1 className="text-3xl font-bold text-blue-400 flex items-center gap-3">
                            <span className="text-4xl">🌿</span>
                            冒险闯关
                        </h1>
                        <button
                            onClick={onExit}
                            className="bg-red-900/300 hover:bg-red-600 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                        >
                            ← 返回世界
                        </button>
                    </div>
                </div>

                {/* 关卡列表 */}
                <div className="max-w-6xl mx-auto p-8">
                    <div className="mb-8">
                        <h2 className="text-2xl font-bold text-white mb-2">选择关卡</h2>
                        <p className="text-slate-500">
                            先完成目标，再答题过关；失败后答对 1 题可重开本关。
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {allLevels.map((level) => (
                            <div
                                key={level.id}
                                className="bg-slate-700/90 backdrop-blur-sm rounded-xl p-6 border border-slate-600 hover:border-emerald-400 shadow-sm transition-all cursor-pointer group"
                                onClick={() => startLevel(level)}
                            >
                                {/* 关卡标题 */}
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-xl font-bold text-white">
                                        关卡 {level.id}: {level.title}
                                    </h3>
                                    <span className={`px-3 py-1 rounded-full text-sm font-bold ${
                                        level.difficulty === 'easy' ? 'bg-green-500' :
                                        level.difficulty === 'medium' ? 'bg-yellow-500' :
                                        'bg-red-900/300'
                                    } text-white`}>
                                        {level.difficulty === 'easy' ? '简单' :
                                         level.difficulty === 'medium' ? '中等' : '困难'}
                                    </span>
                                </div>

                                {/* 描述 */}
                                <p className="text-slate-500 mb-4 text-sm">
                                    {level.description}
                                </p>

                                {/* 目标 */}
                                <div className="mb-4">
                                    <p className="text-blue-400 text-sm font-bold mb-2">目标：</p>
                                    <ul className="space-y-1">
                                        {level.objectives.map((obj, idx) => (
                                            <li key={idx} className="text-slate-500 text-sm flex items-center gap-2">
                                                <span className="text-blue-400">▸</span>
                                                {obj.description}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                {/* 奖励 */}
                                <div className="flex items-center gap-4 text-sm">
                                    <span className="text-blue-400">
                                        <Star className="w-4 h-4 inline mr-1" />{level.rewards.exp} EXP
                                    </span>
                                    <span className="text-amber-500">
                                        <Coins className="w-4 h-4 inline mr-1" />{level.rewards.coins} 金币
                                    </span>
                                </div>

                                {/* 开始按钮 */}
                                <button className="w-full mt-4 bg-blue-600 group-hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
                                    开始挑战 →
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <MobileGameWrapper showController={isTouchDevice}>
            <div className="fixed inset-0 bg-gradient-to-b from-sky-100 to-emerald-50 z-40 flex flex-col">
                {/* 春季主题游戏头部 - 移动端简化 */}
                <div className="bg-slate-800 backdrop-blur-sm border-b border-slate-700 p-2 md:p-4 flex justify-between items-center">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm md:text-xl font-bold truncate text-blue-400">
                            🌿 {selectedCampaign ? `${selectedCampaign.name} - 第${currentLevelIndex + 1}关` : currentLevel?.title}
                        </h2>
                        <p className="text-xs md:text-sm text-slate-400 truncate hidden md:block">
                            {currentCampaignLevel ? currentCampaignLevel.description : currentLevel?.description}
                        </p>
                    </div>
                    <div className="flex gap-2 md:gap-4 flex-shrink-0">
                        <button
                            onClick={restartLevel}
                            data-restart-button
                            className="bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-1 px-2 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-base"
                        >
                            🔄 <span className="hidden md:inline">重新开始</span>
                        </button>
                        <button
                            onClick={() => {
                                destroyPlatformGame();
                                if (expedition) {
                                    // 远征：回到远征地图，而不是战役列表
                                    onExit();
                                    return;
                                }
                                setShowCampaignSelector(true);
                                setSelectedCampaign(null);
                                setCurrentCampaignLevel(null);
                                setCurrentLevel(null);
                            }}
                            className="bg-red-900/300 hover:bg-red-600 text-white font-bold py-1 px-2 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-base"
                        >
                            ← <span className="hidden md:inline">{expedition ? '返回远征地图' : '返回战役选择'}</span>
                        </button>
                    </div>
                </div>

                {/* 游戏容器 - 移动端自适应 */}
                <div className="flex-1 overflow-auto bg-gradient-to-br from-slate-800 to-slate-900 px-2 py-2 md:px-4 md:py-4">
                    <div
                        className="mx-auto flex min-h-full min-w-fit items-center justify-center"
                    >
                        <div
                            ref={parentRef}
                            className="rounded-2xl border border-slate-700/70 bg-slate-950/70 shadow-2xl"
                            style={{
                                width: isTouchDevice ? 'min(100%, 960px)' : 'min(98vw, 1680px)',
                                aspectRatio: isTouchDevice ? '4 / 3' : '16 / 10',
                                minWidth: isTouchDevice ? '320px' : '960px',
                                minHeight: isTouchDevice ? '240px' : '600px',
                                maxHeight: isTouchDevice ? 'calc(100vh - 96px)' : 'calc(100vh - 92px)',
                            }}
                        />
                    </div>
                </div>

            {/* 关卡完成模态框 */}
            {showLevelComplete && levelCompleteData && (
                <LevelCompleteModal
                    isOpen={showLevelComplete}
                    success={levelCompleteData.success}
                    levelData={levelCompleteData}
                    onClose={() => {
                        setShowLevelComplete(false);
                        setLevelCompleteData(null);
                        if (expedition) {
                            // 远征：回到远征地图，由那边决定往哪一层深入
                            onExit();
                            return;
                        }
                        setShowCampaignSelector(true);
                        setSelectedCampaign(null);
                        setCurrentCampaignLevel(null);
                        setCurrentLevel(null);
                    }}
                    onNextLevel={() => {
                        setShowLevelComplete(false);
                        setLevelCompleteData(null);
                        if (expedition) {
                            // 远征：这一层过了，回远征地图继续往深处走
                            expedition.onClear?.(expedition.depth);
                            onExit();
                            return;
                        }
                        // 进入下一关逻辑
                    }}
                    onRetry={() => {
                        setShowLevelComplete(false);
                        setLevelCompleteData(null);
                        restartLevel();
                    }}
                />
            )}

            {/* 题目挑战模态框 */}
            {showQuestion && currentQuestion && currentCampaignLevel && (
                <QuestionModal
                    isOpen={showQuestion}
                    question={currentQuestion}
                    onCorrect={handleQuestionCorrect}
                    onWrong={handleQuestionWrong}
                    onClose={() => setShowQuestion(false)}
                    currentIndex={questionIndex}
                    totalQuestions={currentCampaignLevel.questions.length}
                    timeLimit={60}
                    isFailed={questionMode === 'retry'}
                    mode={questionMode}
                />
            )}

            {/* 答题模态框 */}
            {showQuiz && currentLevel && (
                <QuizModal
                    isOpen={showQuiz}
                    quiz={currentLevel.quiz}
                    onCorrect={handleQuizCorrect}
                    onWrong={handleQuizWrong}
                    onClose={handleQuizClose}
                />
            )}

            {/* 死亡答题模态框 */}
            {showReviveModal && (
                <DeathQuizModal
                    isOpen={showReviveModal}
                    onSuccess={() => {
                        console.log('[PlatformGame] 答题正确，重新开始关卡');
                        setShowReviveModal(false);
                        restartLevel();
                    }}
                />
            )}
            </div>
        </MobileGameWrapper>
    );
}
