unit UnitPedEst.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model,
  {$ELSE}
  UnitBancoDeDados.Model,
  {$ENDIF}
  UnitPedEstAdicionais.Model;
  

type
  [TRecursoServidor('/pedEst')]
  [TNomeTabela('PED_EST', 'PE_CODIGO')]
  TPedEst = class(TTabela)
  private
    { private declarations }
    FObs: string;
    FValor: double;
    FHora: TDateTime;
    FCodigo: integer;
    FGra: integer;
    FEmbalagem: string;
    FPed: integer;
    FPro: integer;
    FQuantidade: double;
    FNome: string;
    FEstado: string;    
  public
    { public declarations }
    [TCampo('PE_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
    property Codigo: integer read FCodigo write FCodigo;
    [TCampo('PE_QUANTIDADE', 'NUMERIC(9,4)')]
    property Quantidade: double read FQuantidade write FQuantidade;
    [TCampo('PE_PRO', 'INTEGER')]
    property Pro: integer read FPro write FPro;
    [TCampo('PE_VALOR', 'NUMERIC(9,4)')]
    property Valor: double read FValor write FValor;
    [TCampo('PE_NOME', 'VARCHAR(30)')]
    property Nome: string read FNome write FNome;
    [TCampo('PE_PED', 'INTEGER')]
    property Ped: integer read FPed write FPed;
    [TCampo('PE_EMBALAGEM', 'VARCHAR(10)')]
    property Embalagem: string read FEmbalagem write FEmbalagem;
    [TCampo('PE_GRA', 'INTEGER')]
    property Gra: integer read FGra write FGra;
    [TCampo('PE_ESTADO', 'CHAR(1)')]
    property Estado: string read FEstado write FEstado;
    [TCampo('PE_OBS', 'VARCHAR(100)')]
    property Obs: string read FObs write FObs;
    [TCampo('PE_HORA', 'TIMER')]
    property Hora: TDateTime read FHora write FHora;    
  end;

  TPedEstResponse = class
  private
    { private declarations }
    FObs: string;
    FValor: double;
    FHora: TDateTime;
    FCodigo: integer;
    FGra: integer;
    FEmbalagem: string;
    FPed: integer;
    FPro: integer;
    FQuantidade: double;
    FNome: string;
    FEstado: string;
    FAdicionais: TArray<TPedEstAdicionais>;    
  public
    { public declarations }
    property Codigo: integer read FCodigo write FCodigo;
    property Quantidade: double read FQuantidade write FQuantidade;
    property Pro: integer read FPro write FPro;
    property Valor: double read FValor write FValor;
    property Nome: string read FNome write FNome;
    property Ped: integer read FPed write FPed;
    property Embalagem: string read FEmbalagem write FEmbalagem;
    property Gra: integer read FGra write FGra;
    property Estado: string read FEstado write FEstado;
    property Obs: string read FObs write FObs;
    property Hora: TDateTime read FHora write FHora; 
    property Adicionais: TArray<TPedEstAdicionais> read FAdicionais write FAdicionais;
    class function FromJsonString(JsonString: string): TPedEstResponse;
  end;

implementation

uses
	Rest.Json;

{ TPedEstResponse }

class function TPedEstResponse.FromJsonString(
  JsonString: string): TPedEstResponse;
begin
  Result := TJson.JsonToObject<TPedEstResponse>(JsonString);
end;

end.
